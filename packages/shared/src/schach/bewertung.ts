/**
 * E279 Schachhaus – Bewertungen. Engine-Werte (Centipawns/Matt) → Gewinnchance in Prozent, Einstufung eines Zugs nach dem
 * Verlust an Gewinnchance und Genauigkeit. Formeln wie bei Lichess (lila: WinPercent/AccuracyPercent, advice-Schwellen
 * 0,1/0,2/0,3 auf der Skala −1…1 = 5/10/15 Prozentpunkte).
 */

/** Wert einer Stellung aus Sicht von Weiß: Centipawns ODER Matt in n (positiv = Weiß setzt matt) */
export interface SchachWert {
  cp?: number;
  matt?: number;
}

/** Eine Zeile der Engine (MultiPV): Wert aus Sicht von Weiß, Hauptvariante als UCI-Züge */
export interface EngineZeile {
  zug: string;
  wert: SchachWert;
  pv: string[];
}

export interface EngineAnalyse {
  fen: string;
  tiefe: number;
  /** beste Zeile zuerst */
  zeilen: EngineZeile[];
}

const cpKappen = (cp: number) => Math.max(-1000, Math.min(1000, cp));

/** Gewinnchance für Weiß in Prozent (0–100) – Lichess: 50 + 50 · (2 / (1 + e^(−0,00368208 · cp)) − 1), cp auf ±1000 gekappt */
export function gewinnchanceWeiss(w: SchachWert): number {
  if (w.matt !== undefined) return w.matt > 0 ? 100 : w.matt < 0 ? 0 : 50;
  const cp = cpKappen(w.cp ?? 0);
  return 50 + 50 * (2 / (1 + Math.exp(-0.00368208 * cp)) - 1);
}

/** Gewinnchance für die angegebene Seite */
export function gewinnchance(w: SchachWert, farbe: 'w' | 'b'): number {
  const g = gewinnchanceWeiss(w);
  return farbe === 'w' ? g : 100 - g;
}

export type ZugEinstufung = 'bester' | 'gut' | 'ungenau' | 'fehler' | 'patzer';

export const EINSTUFUNG_TEXT: Record<ZugEinstufung, string> = {
  bester: 'Bester Zug',
  gut: 'Gut',
  ungenau: 'Ungenau',
  fehler: 'Fehler',
  patzer: 'Patzer',
};
export const EINSTUFUNG_ZEICHEN: Record<ZugEinstufung, string> = { bester: '!', gut: '', ungenau: '?!', fehler: '?', patzer: '??' };
/** PGN-NAG: $1 gut, $2 Fehler, $4 Patzer, $6 ungenau */
export const EINSTUFUNG_NAG: Partial<Record<ZugEinstufung, string>> = { ungenau: '$6', fehler: '$2', patzer: '$4' };

/** Verlust an Gewinnchance (Prozentpunkte, ≥ 0) eines Zugs für die ziehende Seite */
export function verlust(vorher: SchachWert, nachher: SchachWert, farbe: 'w' | 'b'): number {
  return Math.max(0, gewinnchance(vorher, farbe) - gewinnchance(nachher, farbe));
}

/**
 * Einstufung nach Verlust (Lichess: 5/10/15 Punkte). „bester“ = der Zug der Engine. Wer schon klar gewinnt oder klar
 * verliert, bekommt für kleine Verluste keinen Fehler (die Kurve ist dort flach – das macht die Gewinnchance von selbst).
 * Ein verpasstes Matt ist mindestens ein Fehler, ein Zug, der ein Matt für den Gegner zulässt, ein Patzer.
 */
export function einstufen(a: { vorher: SchachWert; nachher: SchachWert; farbe: 'w' | 'b'; warBester: boolean }): ZugEinstufung {
  const { vorher, nachher, farbe } = a;
  const eigenesMatt = (w: SchachWert) => w.matt !== undefined && (farbe === 'w' ? w.matt > 0 : w.matt < 0);
  const gegnerMatt = (w: SchachWert) => w.matt !== undefined && (farbe === 'w' ? w.matt < 0 : w.matt > 0);
  if (a.warBester) return 'bester';
  if (gegnerMatt(nachher) && !gegnerMatt(vorher)) return 'patzer';
  const v = verlust(vorher, nachher, farbe);
  if (v >= 15) return 'patzer';
  if (v >= 10) return 'fehler';
  if (eigenesMatt(vorher) && !eigenesMatt(nachher)) return gewinnchance(nachher, farbe) >= 90 ? 'ungenau' : 'fehler';
  if (v >= 5) return 'ungenau';
  return 'gut';
}

/** Genauigkeit eines Zugs in Prozent (Lichess: 103,1668 · e^(−0,04354 · Verlust) − 3,1669, auf 0–100 begrenzt) */
export function zugGenauigkeit(verlustPunkte: number): number {
  return Math.max(0, Math.min(100, 103.1668 * Math.exp(-0.04354 * verlustPunkte) - 3.1669));
}

/** Genauigkeit einer Partie = Mittel der Zug-Genauigkeiten (einfaches Mittel; Lichess gewichtet zusätzlich nach Schwankung) */
export function partieGenauigkeit(verluste: number[]): number | null {
  if (!verluste.length) return null;
  return Math.round((verluste.reduce((s, v) => s + zugGenauigkeit(v), 0) / verluste.length) * 10) / 10;
}

/** „+1,3“, „−0,4“, „#3“, „#−2“ – aus Sicht von Weiß */
export function wertText(w: SchachWert): string {
  if (w.matt !== undefined) return `#${w.matt}`;
  const cp = (w.cp ?? 0) / 100;
  return `${cp > 0 ? '+' : cp < 0 ? '−' : '±'}${Math.abs(cp).toFixed(1).replace('.', ',')}`;
}

/**
 * Eine UCI-Zeile „info … score cp 34 … pv e2e4 e7e5“ lesen. Der Wert der Engine gilt aus Sicht der Seite am Zug –
 * hier wird er auf die Sicht von Weiß gedreht. Ohne score/pv (z. B. „info string …“) → null.
 */
export function uciInfoLesen(zeile: string, amZug: 'w' | 'b'): { tiefe: number; multipv: number; wert: SchachWert; pv: string[]; grenze: boolean } | null {
  if (!zeile.startsWith('info ') || !/ pv /.test(zeile) || !/ score /.test(zeile)) return null;
  const t = zeile.split(/\s+/);
  const nach = (k: string) => {
    const i = t.indexOf(k);
    return i >= 0 ? t[i + 1] : undefined;
  };
  const tiefe = Number(nach('depth') ?? 0);
  const multipv = Number(nach('multipv') ?? 1);
  const si = t.indexOf('score');
  const art = t[si + 1];
  const zahl = Number(t[si + 2]);
  if (!Number.isFinite(zahl)) return null;
  const dreh = amZug === 'w' ? 1 : -1;
  const wert: SchachWert = art === 'mate' ? { matt: zahl * dreh } : { cp: zahl * dreh };
  const grenze = t[si + 3] === 'lowerbound' || t[si + 3] === 'upperbound';
  const pv = t.slice(t.indexOf('pv') + 1).filter((x) => /^[a-h][1-8][a-h][1-8][qrbn]?$/.test(x));
  if (!pv.length) return null;
  return { tiefe, multipv, wert, pv, grenze };
}
