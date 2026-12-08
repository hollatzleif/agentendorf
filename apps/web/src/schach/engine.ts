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
  const neu = new UciEngine({ senden: (z) => w.postMessage(z), hoeren: (f) => hoerer.push(f) });
  // E282: Absturz/Ladefehler im Worker sofort melden (vorher: 30 s Stille, dann „antwortet nicht“ – und tot bis zum Neuladen)
  w.onerror = (e) => {
    e.preventDefault();
    console.warn('Stockfish-Worker:', e.message);
    neu.fehlerMelden(new Error(`Die Engine ist ausgefallen${e.message ? ` (${e.message})` : ''}.`));
  };
  w.onmessageerror = () => neu.fehlerMelden(new Error('Die Engine ist ausgefallen.'));
  worker = w;
  engine = neu;
  return engine;
}

/** Ausgefallene Engine wegwerfen – der nächste Auftrag startet einen frischen Worker */
function wegwerfen() {
  worker?.terminate();
  engine = null;
  worker = null;
}

export async function analysieren(a: AnalyseAuftrag, vorrang = false): Promise<EngineAnalyse> {
  if (engine?.kaputt) wegwerfen();
  try {
    return await holen().analysieren(a, vorrang);
  } catch (e) {
    if (!engine?.kaputt) throw e;
    // einmal mit frischem Worker versuchen
    wegwerfen();
    return holen().analysieren(a, vorrang);
  }
}

/** Testhilfe (e2e): Worker abschießen, als wäre er abgestürzt */
export function engineAbsturzSpielen() {
  const e = engine;
  worker?.terminate();
  e?.fehlerMelden(new Error('Die Engine ist ausgefallen (Test).'));
}

/** Beim Verlassen der Seite: Worker beenden (spart Speicher am Handy) */
export function engineBeenden() {
  engine?.beenden();
  worker?.terminate();
  engine = null;
  worker = null;
}

export const istAbgebrochen = (e: unknown) => e instanceof Error && e.message === 'abgebrochen';

// Testhilfe (e2e, wie window.__dorf): Absturz des Workers nachstellen
(globalThis as { __schach?: unknown }).__schach = { absturz: engineAbsturzSpielen };
