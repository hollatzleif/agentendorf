import { spawn, type ChildProcessWithoutNullStreams } from 'node:child_process';
import { createRequire } from 'node:module';
import { UciEngine, type AnalyseAuftrag, type EngineAnalyse } from '@dorf/shared/schach';
import { DorfFehler } from '../fehler.js';

/**
 * E279 – Stockfish auf dem Server (für die Werkzeuge des Trainers: schach_stellung, schach_zug_pruefen; Fehlerkatalog).
 * Dasselbe WebAssembly wie im Browser (npm „stockfish“, lite single-threaded, GPL-3), aber in einem eigenen
 * Node-Kindprozess: Hängt oder stirbt die Engine, wird nur sie neu gestartet – der Server läuft weiter.
 * Grenzen: höchstens Tiefe 20 bzw. 5 s je Analyse, eine Analyse zugleich (Warteschlange im UciEngine).
 */
export const SERVER_TIEFE_MAX = 20;
export const SERVER_MS_MAX = 5000;

export class ServerEngine {
  private kind: ChildProcessWithoutNullStreams | null = null;
  private engine: UciEngine | null = null;
  private pfad: string | null;

  constructor(o: { pfad?: string | null } = {}) {
    if (o.pfad !== undefined) this.pfad = o.pfad;
    else {
      try {
        const require = createRequire(import.meta.url);
        this.pfad = (require('stockfish') as { findEngine(n: string): string }).findEngine('lite-single');
      } catch {
        this.pfad = null;
      }
    }
  }

  get verfuegbar() {
    return !!this.pfad;
  }

  private starten(): UciEngine {
    if (this.engine) return this.engine;
    if (!this.pfad) throw new DorfFehler(503, 'Die Schach-Engine (Stockfish) ist auf dem Server nicht installiert.');
    const kind = spawn(process.execPath, [this.pfad], { stdio: 'pipe' });
    this.kind = kind;
    let rest = '';
    const hoerer: ((z: string) => void)[] = [];
    kind.stdout.on('data', (d: Buffer) => {
      rest += d.toString('utf8');
      const zeilen = rest.split('\n');
      rest = zeilen.pop() ?? '';
      for (const z of zeilen) for (const h of hoerer) h(z.trim());
    });
    const engine = new UciEngine({ senden: (z) => kind.stdin.writable && kind.stdin.write(`${z}\n`), hoeren: (f) => hoerer.push(f) });
    kind.on('exit', () => {
      // E282: gestorbene Engine sofort melden, statt auf die Zeitgrenze zu warten
      engine.fehlerMelden(new Error('Die Engine ist ausgefallen.'));
      if (this.kind === kind) {
        this.kind = null;
        this.engine = null;
      }
    });
    kind.stdin.on('error', () => {});
    this.engine = engine;
    return engine;
  }

  async analysieren(a: AnalyseAuftrag): Promise<EngineAnalyse> {
    const auftrag: AnalyseAuftrag = {
      fen: a.fen,
      multipv: Math.max(1, Math.min(5, a.multipv ?? 3)),
      ...(a.ms ? { ms: Math.max(50, Math.min(SERVER_MS_MAX, a.ms)) } : { tiefe: Math.max(1, Math.min(SERVER_TIEFE_MAX, a.tiefe ?? 14)) }),
    };
    const e = this.starten();
    try {
      return await e.analysieren(auftrag);
    } catch (err) {
      // hängt die Engine: Prozess beenden, beim nächsten Mal frisch starten
      this.beenden();
      throw new DorfFehler(503, `Schach-Engine: ${(err as Error).message}`);
    }
  }

  beenden() {
    const k = this.kind;
    this.kind = null;
    this.engine = null;
    if (k && !k.killed) k.kill('SIGKILL');
  }
}
