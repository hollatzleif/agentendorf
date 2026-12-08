import { UciEngine, type AnalyseAuftrag, type EngineAnalyse } from '@dorf/shared/schach';
import sfJs from 'stockfish/bin/stockfish-19-lite-single.js?url';
import sfWasm from 'stockfish/bin/stockfish-19-lite-single.wasm?url';

/**
 * E279 – Stockfish im Browser (Web Worker, WebAssembly, ein Kern, ~2 MB): rechnet auf Leifs Gerät, kostet nichts und
 * antwortet ohne Server. Die Engine findet ihr .wasm über den Hash der Worker-Adresse. Eine Engine für die ganze Seite;
 * Gegner-Züge und Bewertungen teilen sich die Warteschlange des UciEngine.
 */
let engine: UciEngine | null = null;
let worker: Worker | null = null;

function holen(): UciEngine {
  if (engine) return engine;
  const w = new Worker(`${sfJs}#${encodeURIComponent(sfWasm)}`);
  const hoerer: ((z: string) => void)[] = [];
  w.onmessage = (e: MessageEvent) => {
    const t = typeof e.data === 'string' ? e.data : String(e.data ?? '');
    for (const z of t.split('\n')) for (const h of hoerer) h(z.trim());
  };
  worker = w;
  engine = new UciEngine({ senden: (z) => w.postMessage(z), hoeren: (f) => hoerer.push(f) });
  return engine;
}

export function analysieren(a: AnalyseAuftrag, vorrang = false): Promise<EngineAnalyse> {
  return holen().analysieren(a, vorrang);
}

/** Beim Verlassen der Seite: Worker beenden (spart Speicher am Handy) */
export function engineBeenden() {
  engine?.beenden();
  worker?.terminate();
  engine = null;
  worker = null;
}

export const istAbgebrochen = (e: unknown) => e instanceof Error && e.message === 'abgebrochen';
