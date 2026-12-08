import { Chess } from 'chess.js';

/**
 * E283: Töne im Schachhaus – selbst erzeugt mit WebAudio (keine fremden Dateien, keine Lizenzfragen).
 * zug = Holzklick, schlagen = härterer Doppelklick, rochade = zwei weiche Klicks, schach = zwei Töne,
 * matt = kleine Fanfare, ende = ruhiger Akkord (Remis/Aufgabe), falsch = tiefer Ton (Rätsel daneben).
 * An/aus je Gerät (localStorage), der AudioContext entsteht erst beim ersten Ton (nach Leifs Geste).
 */
export type KlangArt = 'zug' | 'schlagen' | 'rochade' | 'schach' | 'matt' | 'ende' | 'falsch';

const MERKER = 'schach-ton';

export const tonAn = () => localStorage.getItem(MERKER) !== 'aus';
export const tonSetzen = (an: boolean) => localStorage.setItem(MERKER, an ? 'an' : 'aus');

/** Welcher Ton passt zum Zug? (Matt vor Schach vor Schlagen vor Rochade) */
export function klangFuerZug(fenVorher: string, uci: string): KlangArt | null {
  try {
    const c = new Chess(fenVorher);
    const m = c.move({ from: uci.slice(0, 2), to: uci.slice(2, 4), ...(uci[4] ? { promotion: uci[4] } : {}) });
    if (c.isCheckmate()) return 'matt';
    if (c.inCheck()) return 'schach';
    if (m.captured) return 'schlagen';
    if (m.flags.includes('k') || m.flags.includes('q')) return 'rochade';
    return 'zug';
  } catch {
    return null;
  }
}

let ctx: AudioContext | null = null;
function kontext(): AudioContext | null {
  if (ctx) return ctx;
  const K = globalThis.AudioContext ?? (globalThis as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!K) return null;
  try {
    ctx = new K();
  } catch {
    return null;
  }
  return ctx;
}

/** kurzes Rauschen durch einen Bandpass = Holzklick */
function klick(c: AudioContext, t: number, frequenz: number, laut: number, dauer = 0.06) {
  const n = Math.ceil(c.sampleRate * dauer);
  const puffer = c.createBuffer(1, n, c.sampleRate);
  const d = puffer.getChannelData(0);
  for (let i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / n, 4);
  const q = c.createBufferSource();
  q.buffer = puffer;
  const f = c.createBiquadFilter();
  f.type = 'bandpass';
  f.frequency.value = frequenz;
  f.Q.value = 3;
  const g = c.createGain();
  g.gain.value = laut;
  q.connect(f).connect(g).connect(c.destination);
  q.start(t);
  // Körper des Holzes: ganz kurzer tiefer Ton
  ton(c, t, frequenz / 6, dauer * 1.4, laut * 0.35, 'sine');
}

function ton(c: AudioContext, t: number, frequenz: number, dauer: number, laut: number, form: OscillatorType = 'triangle') {
  const o = c.createOscillator();
  o.type = form;
  o.frequency.value = frequenz;
  const g = c.createGain();
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(laut, t + 0.012);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dauer);
  o.connect(g).connect(c.destination);
  o.start(t);
  o.stop(t + dauer + 0.02);
}

/** Spielt den Ton, wenn Töne an sind. Testhilfe: window.__schachKlang zählt mit. */
export function klangSpielen(art: KlangArt | null) {
  if (!art || !tonAn()) return;
  const liste = ((globalThis as unknown as { __schachKlang?: KlangArt[] }).__schachKlang ??= []);
  liste.push(art);
  const c = kontext();
  if (!c) return;
  if (c.state === 'suspended') void c.resume().catch(() => undefined);
  const t = c.currentTime + 0.01;
  switch (art) {
    case 'zug':
      klick(c, t, 1800, 0.9);
      break;
    case 'schlagen':
      klick(c, t, 2400, 1.0, 0.05);
      klick(c, t + 0.07, 1500, 1.1);
      break;
    case 'rochade':
      klick(c, t, 1700, 0.8);
      klick(c, t + 0.11, 1900, 0.8);
      break;
    case 'schach':
      klick(c, t, 1800, 0.8);
      ton(c, t + 0.02, 784, 0.22, 0.18);
      ton(c, t + 0.14, 1047, 0.32, 0.18);
      break;
    case 'matt':
      klick(c, t, 1800, 0.8);
      [523, 659, 784].forEach((f, i) => ton(c, t + 0.05 + i * 0.12, f, 0.3, 0.16));
      for (const f of [523, 659, 784, 1047]) ton(c, t + 0.45, f, 1.1, 0.1);
      break;
    case 'ende':
      for (const f of [440, 554, 659]) ton(c, t, f, 0.9, 0.09, 'sine');
      break;
    case 'falsch':
      ton(c, t, 196, 0.35, 0.16, 'square');
      break;
  }
}
