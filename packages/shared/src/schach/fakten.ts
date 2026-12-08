import { Chess, type Color, type PieceSymbol, type Square } from 'chess.js';

/**
 * E279 Schachhaus – Fakten einer Stellung, OHNE KI: Material, hängende Figuren, Drohungen des Gegners (über einen
 * „Nullzug“: was täte er, wenn er jetzt dran wäre?), Gabeln, Fesselungen, Königssicherheit. Das Sprachmodell bekommt
 * diese Fakten und formuliert nur – es soll nichts selbst „sehen“ müssen.
 */

export const FIGUR_WERT: Record<PieceSymbol, number> = { p: 1, n: 3, b: 3, r: 5, q: 9, k: 0 };
export const FIGUR_NAME: Record<PieceSymbol, string> = { p: 'Bauer', n: 'Springer', b: 'Läufer', r: 'Turm', q: 'Dame', k: 'König' };
/** Akkusativ für „schlägt deinen …“ */
export const FIGUR_AKK: Record<PieceSymbol, string> = { p: 'Bauern', n: 'Springer', b: 'Läufer', r: 'Turm', q: 'Dame', k: 'König' };
const FIGUR_ARTIKEL: Record<PieceSymbol, string> = { p: 'der', n: 'der', b: 'der', r: 'der', q: 'die', k: 'der' };
/** „dein Springer“ / „deine Dame“ */
export function deine(t: PieceSymbol, akk = false): string {
  if (t === 'q') return 'deine Dame';
  return akk ? `deinen ${FIGUR_AKK[t]}` : `dein ${FIGUR_NAME[t]}`;
}
export function seine(t: PieceSymbol, akk = false): string {
  if (t === 'q') return 'seine Dame';
  return akk ? `seinen ${FIGUR_AKK[t]}` : `sein ${FIGUR_NAME[t]}`;
}
export function derFigur(t: PieceSymbol): string {
  return `${FIGUR_ARTIKEL[t]} ${FIGUR_NAME[t]}`;
}

export const gegner = (c: Color): Color => (c === 'w' ? 'b' : 'w');

/** SAN mit deutschen Figurenbuchstaben (K D T L S; Umwandlung =D) – PGN und Engine bleiben englisch */
export function sanDeutsch(san: string): string {
  return san.replace(/[KQRBN]/g, (x) => ({ K: 'K', Q: 'D', R: 'T', B: 'L', N: 'S' })[x]!);
}
/** Deutsche Figurenbuchstaben zurück nach SAN (für Züge, die der Trainer nennt) */
export function sanEnglisch(san: string): string {
  return san.replace(/[KDTLS]/g, (x) => ({ K: 'K', D: 'Q', T: 'R', L: 'B', S: 'N' })[x]!);
}

const DATEIEN = 'abcdefgh';
const feld = (d: number, r: number) => `${DATEIEN[d]}${r + 1}` as Square;
const lage = (s: Square) => ({ d: DATEIEN.indexOf(s[0]!), r: Number(s[1]) - 1 });
const imBrett = (d: number, r: number) => d >= 0 && d < 8 && r >= 0 && r < 8;

type Brett = Map<Square, { type: PieceSymbol; color: Color }>;
function brettVon(c: Chess): Brett {
  const b: Brett = new Map();
  for (const reihe of c.board()) for (const x of reihe) if (x) b.set(x.square, { type: x.type, color: x.color });
  return b;
}

const RICHTUNG: Record<'b' | 'r', [number, number][]> = {
  b: [
    [1, 1],
    [1, -1],
    [-1, 1],
    [-1, -1],
  ],
  r: [
    [1, 0],
    [-1, 0],
    [0, 1],
    [0, -1],
  ],
};

/** Felder, die die Figur auf s angreift (Pseudo-Angriffe, Fesselungen nicht beachtet) */
export function angriffsFelder(b: Brett, s: Square): Square[] {
  const f = b.get(s);
  if (!f) return [];
  const { d, r } = lage(s);
  const aus: Square[] = [];
  const schritt = (liste: [number, number][]) => {
    for (const [dd, dr] of liste) if (imBrett(d + dd, r + dr)) aus.push(feld(d + dd, r + dr));
  };
  const strahl = (liste: [number, number][]) => {
    for (const [dd, dr] of liste) {
      let x = d + dd;
      let y = r + dr;
      while (imBrett(x, y)) {
        const z = feld(x, y);
        aus.push(z);
        if (b.has(z)) break;
        x += dd;
        y += dr;
      }
    }
  };
  if (f.type === 'p') schritt(f.color === 'w' ? [[-1, 1], [1, 1]] : [[-1, -1], [1, -1]]);
  else if (f.type === 'n') schritt([[1, 2], [2, 1], [2, -1], [1, -2], [-1, -2], [-2, -1], [-2, 1], [-1, 2]]);
  else if (f.type === 'k') schritt([[1, 0], [1, 1], [0, 1], [-1, 1], [-1, 0], [-1, -1], [0, -1], [1, -1]]);
  else {
    if (f.type === 'b' || f.type === 'q') strahl(RICHTUNG.b);
    if (f.type === 'r' || f.type === 'q') strahl(RICHTUNG.r);
  }
  return aus;
}

export interface HaengendeFigur {
  feld: Square;
  figur: PieceSymbol;
  farbe: Color;
  /** billigster Angreifer */
  angreifer: { feld: Square; figur: PieceSymbol };
  verteidigt: boolean;
}

/** Figuren der Farbe, die geschlagen werden können, ohne dass es sich für den Gegner nicht lohnt (unverteidigt oder billiger angegriffen) */
export function haengend(c: Chess, farbe: Color): HaengendeFigur[] {
  const b = brettVon(c);
  const aus: HaengendeFigur[] = [];
  for (const [s, f] of b) {
    if (f.color !== farbe || f.type === 'k') continue;
    const angreifer = c.attackers(s, gegner(farbe));
    if (!angreifer.length) continue;
    const billig = angreifer.map((a) => ({ feld: a, figur: b.get(a)!.type })).sort((x, y) => FIGUR_WERT[x.figur] - FIGUR_WERT[y.figur] || (x.figur === 'k' ? 1 : -1))[0]!;
    const verteidigt = c.attackers(s, farbe).length > 0;
    // Ein König kann nur schlagen, wenn das Feld nicht verteidigt ist
    if (billig.figur === 'k' && verteidigt) continue;
    if (!verteidigt || FIGUR_WERT[billig.figur] < FIGUR_WERT[f.type]) aus.push({ feld: s, figur: f.type, farbe, angreifer: billig, verteidigt });
  }
  return aus.sort((x, y) => FIGUR_WERT[y.figur] - FIGUR_WERT[x.figur]);
}

export interface Gabel {
  /** Feld der gabelnden Figur */
  feld: Square;
  figur: PieceSymbol;
  ziele: { feld: Square; figur: PieceSymbol }[];
}

/** Greift die Figur auf s mindestens zwei lohnende Ziele an (König, Wertvolleres, Unverteidigtes)? */
export function gabelVon(c: Chess, s: Square): Gabel | null {
  const b = brettVon(c);
  const f = b.get(s);
  if (!f) return null;
  const ziele: Gabel['ziele'] = [];
  for (const z of angriffsFelder(b, s)) {
    const t = b.get(z);
    if (!t || t.color === f.color) continue;
    const verteidigt = c.attackers(z, t.color).length > 0;
    if (t.type === 'k' || FIGUR_WERT[t.type] > FIGUR_WERT[f.type] || (!verteidigt && t.type !== 'p')) ziele.push({ feld: z, figur: t.type });
  }
  return ziele.length >= 2 ? { feld: s, figur: f.type, ziele } : null;
}

export interface Fesselung {
  /** gefesselte Figur */
  feld: Square;
  figur: PieceSymbol;
  farbe: Color;
  /** wer fesselt */
  durch: { feld: Square; figur: PieceSymbol };
  /** worauf (König = absolut) */
  auf: { feld: Square; figur: PieceSymbol };
}

/** Fesselungen von Figuren der Farbe (an König oder Dame) */
export function fesselungen(c: Chess, farbe: Color): Fesselung[] {
  const b = brettVon(c);
  const aus: Fesselung[] = [];
  for (const [s, f] of b) {
    if (f.color === farbe || !['b', 'r', 'q'].includes(f.type)) continue;
    const richtungen = f.type === 'q' ? [...RICHTUNG.b, ...RICHTUNG.r] : RICHTUNG[f.type as 'b' | 'r'];
    const { d, r } = lage(s);
    for (const [dd, dr] of richtungen) {
      let x = d + dd;
      let y = r + dr;
      let erste: { feld: Square; figur: PieceSymbol } | null = null;
      while (imBrett(x, y)) {
        const z = feld(x, y);
        const t = b.get(z);
        if (t) {
          if (t.color !== farbe) break;
          if (!erste) {
            if (t.type === 'k') break;
            erste = { feld: z, figur: t.type };
          } else {
            if (t.type === 'k' || (t.type === 'q' && FIGUR_WERT[f.type] < 9) || (t.type === 'r' && FIGUR_WERT[f.type] < 5 && erste.figur !== 'q'))
              aus.push({ feld: erste.feld, figur: erste.figur, farbe, durch: { feld: s, figur: f.type }, auf: { feld: z, figur: t.type } });
            break;
          }
        }
        x += dd;
        y += dr;
      }
    }
  }
  return aus;
}

export interface Drohung {
  san: string;
  uci: string;
  art: 'matt' | 'schlagen' | 'gabel' | 'schach';
  text: string;
  /** grober Gewinn in Bauerneinheiten (für die Reihenfolge) */
  gewinn: number;
}

function uciVon(m: { from: string; to: string; promotion?: string }) {
  return `${m.from}${m.to}${m.promotion ?? ''}`;
}

/** Die Stellung, als wäre die andere Seite am Zug (Nullzug). Im Schach gibt es keinen Nullzug → null. */
export function nullzug(c: Chess): Chess | null {
  if (c.inCheck()) return null;
  const t = c.fen().split(' ');
  t[1] = t[1] === 'w' ? 'b' : 'w';
  t[3] = '-';
  try {
    return new Chess(t.join(' '));
  } catch {
    return null;
  }
}

/** Was droht der Gegner der Seite am Zug, wenn sie nichts täte? (Matt in 1, Material, Gabeln) – höchstens 4 */
export function drohungen(c: Chess): Drohung[] {
  const n = nullzug(c);
  if (!n) return [];
  const opfer = c.turn();
  const aus: Drohung[] = [];
  for (const m of n.moves({ verbose: true })) {
    n.move(m);
    const matt = n.isCheckmate();
    const schach = n.inCheck();
    let gabel: Gabel | null = null;
    if (!matt) gabel = gabelVon(n, m.to as Square);
    n.undo();
    const de = sanDeutsch(m.san);
    if (matt) {
      aus.push({ san: m.san, uci: uciVon(m), art: 'matt', text: `${de} wäre Matt`, gewinn: 100 });
      continue;
    }
    if (m.captured) {
      const wert = FIGUR_WERT[m.captured];
      const gedeckt = c.attackers(m.to as Square, opfer).length > 0;
      const netto = gedeckt ? wert - FIGUR_WERT[m.piece] : wert;
      if (netto > 0) aus.push({ san: m.san, uci: uciVon(m), art: 'schlagen', text: `${de} schlägt ${deine(m.captured, true)} auf ${m.to}${gedeckt ? '' : ' (ungedeckt)'}`, gewinn: netto });
      continue;
    }
    if (gabel) {
      const sicher = c.attackers(m.to as Square, opfer).length === 0 || FIGUR_WERT[m.piece] <= 1;
      if (sicher) aus.push({ san: m.san, uci: uciVon(m), art: 'gabel', text: `${de} greift ${gabel.ziele.map((z) => `${FIGUR_NAME[z.figur]} ${z.feld}`).join(' und ')} zugleich an (Gabel)`, gewinn: Math.min(...gabel.ziele.map((z) => FIGUR_WERT[z.figur] || 10)) - 0.5 });
      continue;
    }
    if (schach && m.piece !== 'p') continue; // bloße Schachs zählen nicht als Drohung
  }
  return aus.sort((x, y) => y.gewinn - x.gewinn).slice(0, 4);
}

export interface Koenig {
  feld: Square;
  rochiert: boolean;
  /** eigene Bauern direkt vor dem König (drei Linien, ein bis zwei Reihen vor ihm) */
  bauernschild: number;
  /** angegriffene Nachbarfelder */
  angriffeUmDenKoenig: number;
  /** offene/halboffene Linien am König (ohne eigenen Bauern) */
  offeneLinien: number;
}

export function koenigslage(c: Chess, farbe: Color): Koenig | null {
  const b = brettVon(c);
  const k = [...b].find(([, f]) => f.type === 'k' && f.color === farbe)?.[0];
  if (!k) return null;
  const { d, r } = lage(k);
  const vor = farbe === 'w' ? 1 : -1;
  let schild = 0;
  let offen = 0;
  for (let x = d - 1; x <= d + 1; x++) {
    if (x < 0 || x > 7) continue;
    for (const y of [r + vor, r + 2 * vor]) if (imBrett(x, y) && b.get(feld(x, y))?.type === 'p' && b.get(feld(x, y))?.color === farbe) schild++;
    let eigenerBauer = false;
    for (let y = 0; y < 8; y++) if (b.get(feld(x, y))?.type === 'p' && b.get(feld(x, y))?.color === farbe) eigenerBauer = true;
    if (!eigenerBauer) offen++;
  }
  let angriffe = 0;
  for (let x = d - 1; x <= d + 1; x++) for (let y = r - 1; y <= r + 1; y++) if (imBrett(x, y) && (x !== d || y !== r) && c.isAttacked(feld(x, y), gegner(farbe))) angriffe++;
  const grund = farbe === 'w' ? '1' : '8';
  const rochiert = (k === `g${grund}` || k === `h${grund}` || k === `c${grund}` || k === `b${grund}` || k === `a${grund}`) && !c.getCastlingRights(farbe).k && !c.getCastlingRights(farbe).q;
  return { feld: k, rochiert, bauernschild: schild, angriffeUmDenKoenig: angriffe, offeneLinien: offen };
}

export type Phase = 'eroeffnung' | 'mittelspiel' | 'endspiel';
export const PHASE_TEXT: Record<Phase, string> = { eroeffnung: 'Eröffnung', mittelspiel: 'Mittelspiel', endspiel: 'Endspiel' };

export function material(c: Chess): { w: number; b: number } {
  const m = { w: 0, b: 0 };
  for (const reihe of c.board()) for (const x of reihe) if (x) m[x.color] += FIGUR_WERT[x.type];
  return m;
}

/** Eröffnung bis Zug 10 (solange noch kaum getauscht ist), Endspiel bei wenig Material ohne Bauern (je Seite ≤ 13 bzw. ohne Damen ≤ 20 gesamt) */
export function phase(c: Chess): Phase {
  let schwer = 0;
  let damen = 0;
  for (const reihe of c.board()) for (const x of reihe) if (x && x.type !== 'p' && x.type !== 'k') (schwer += FIGUR_WERT[x.type]), x.type === 'q' && damen++;
  if (schwer <= 26 || (damen === 0 && schwer <= 32)) return 'endspiel';
  if (c.moveNumber() <= 10 && schwer >= 56) return 'eroeffnung';
  return 'mittelspiel';
}

export interface StellungsFakten {
  fen: string;
  amZug: Color;
  material: { w: number; b: number };
  phase: Phase;
  schach: boolean;
  matt: boolean;
  patt: boolean;
  remis: boolean;
  haengend: { w: HaengendeFigur[]; b: HaengendeFigur[] };
  /** was der Gegner der Seite am Zug droht */
  drohungen: Drohung[];
  fesselungen: { w: Fesselung[]; b: Fesselung[] };
  koenig: { w: Koenig | null; b: Koenig | null };
  zuege: number;
}

export function stellungsFakten(fen: string): StellungsFakten {
  const c = new Chess(fen);
  return {
    fen: c.fen(),
    amZug: c.turn(),
    material: material(c),
    phase: phase(c),
    schach: c.inCheck(),
    matt: c.isCheckmate(),
    patt: c.isStalemate(),
    remis: c.isDraw(),
    haengend: { w: haengend(c, 'w'), b: haengend(c, 'b') },
    drohungen: drohungen(c),
    fesselungen: { w: fesselungen(c, 'w'), b: fesselungen(c, 'b') },
    koenig: { w: koenigslage(c, 'w'), b: koenigslage(c, 'b') },
    zuege: c.moves().length,
  };
}

const FARBE: Record<Color, string> = { w: 'Weiß', b: 'Schwarz' };

/** Fakten als knapper deutscher Text (für das Sprachmodell und die Anzeige „Was droht?“) */
export function faktenText(f: StellungsFakten): string {
  const z: string[] = [];
  z.push(`${FARBE[f.amZug]} am Zug · ${PHASE_TEXT[f.phase]} · Material Weiß ${f.material.w} : Schwarz ${f.material.b}${f.schach ? ' · SCHACH' : ''}${f.matt ? ' · MATT' : f.patt ? ' · PATT' : ''}`);
  for (const farbe of ['w', 'b'] as Color[]) {
    const h = f.haengend[farbe];
    if (h.length) z.push(`Hängend (${FARBE[farbe]}): ${h.map((x) => `${FIGUR_NAME[x.figur]} ${x.feld} (angegriffen von ${FIGUR_NAME[x.angreifer.figur]} ${x.angreifer.feld}${x.verteidigt ? ', gedeckt, aber billiger angegriffen' : ', ungedeckt'})`).join('; ')}`);
    const p = f.fesselungen[farbe];
    if (p.length) z.push(`Gefesselt (${FARBE[farbe]}): ${p.map((x) => `${FIGUR_NAME[x.figur]} ${x.feld} durch ${FIGUR_NAME[x.durch.figur]} ${x.durch.feld} an ${derFigur(x.auf.figur).replace(/^(der|die) /, '')} ${x.auf.feld}`).join('; ')}`);
    const k = f.koenig[farbe];
    if (k) z.push(`König ${FARBE[farbe]} ${k.feld}: ${k.rochiert ? 'rochiert' : 'nicht rochiert'}, Bauernschild ${k.bauernschild}, angegriffene Nachbarfelder ${k.angriffeUmDenKoenig}, Linien ohne eigenen Bauern ${k.offeneLinien}`);
  }
  if (f.drohungen.length) z.push(`Drohungen gegen ${FARBE[f.amZug]} (wenn ${FARBE[f.amZug]} nichts tut): ${f.drohungen.map((d) => d.text).join('; ')}`);
  else if (!f.schach) z.push(`Keine unmittelbare Drohung gegen ${FARBE[f.amZug]} erkannt.`);
  return z.join('\n');
}
