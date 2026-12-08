import { Chess, type Color, type Move, type PieceSymbol, type Square } from 'chess.js';
import { einstufen, EINSTUFUNG_TEXT, gewinnchance, verlust, zugGenauigkeit, type EngineAnalyse, type SchachWert, type ZugEinstufung } from './bewertung.js';
import { deine, drohungen, fesselungen, FIGUR_NAME, FIGUR_WERT, gabelVon, material, phase, sanDeutsch, seine, type Phase } from './fakten.js';

/**
 * E279 – Urteil über einen Zug und gestufte Tipps, nur aus Engine + Stellungs-Code (keine KI, kostet nichts, kommt sofort).
 * Das Motiv eines Fehlers (Etappe 2: Fehlerkatalog) wird hier bestimmt.
 */

export type FehlerMotiv =
  | 'matt_zugelassen'
  | 'matt_verpasst'
  | 'figur_haengt'
  | 'gabel_zugelassen'
  | 'schlagen_verpasst'
  | 'gabel_verpasst'
  | 'fesselung'
  | 'koenigssicherheit'
  | 'stellung';

export const MOTIV_TEXT: Record<FehlerMotiv, string> = {
  matt_zugelassen: 'Matt übersehen',
  matt_verpasst: 'Matt verpasst',
  figur_haengt: 'Figur eingestellt',
  gabel_zugelassen: 'Gabel zugelassen',
  schlagen_verpasst: 'Material liegen gelassen',
  gabel_verpasst: 'Gabel verpasst',
  fesselung: 'Fesselung',
  koenigssicherheit: 'Königssicherheit',
  stellung: 'Stellungsspiel',
};

/** Lichess-Rätselthemen je Motiv (Etappe 2: passende Rätsel aus der Lichess-Datenbank) */
export const MOTIV_THEMEN: Record<FehlerMotiv, string[]> = {
  matt_zugelassen: ['mateIn1', 'mateIn2'],
  matt_verpasst: ['mateIn1', 'mateIn2', 'mateIn3'],
  figur_haengt: ['hangingPiece'],
  gabel_zugelassen: ['fork'],
  schlagen_verpasst: ['hangingPiece', 'trappedPiece'],
  gabel_verpasst: ['fork', 'doubleAttack'],
  fesselung: ['pin', 'skewer'],
  koenigssicherheit: ['kingsideAttack', 'exposedKing'],
  stellung: ['advantage', 'crushing'],
};

export interface ZugUrteil {
  uci: string;
  san: string;
  farbe: Color;
  einstufung: ZugEinstufung;
  /** Verlust an Gewinnchance in Prozentpunkten */
  verlust: number;
  genauigkeit: number;
  vorher: SchachWert;
  nachher: SchachWert;
  gewinnchanceVorher: number;
  gewinnchanceNachher: number;
  bester: { uci: string; san: string; pvSan: string[] } | null;
  /** Antwort des Gegners laut Engine (nach dem gespielten Zug) */
  antwort: { uci: string; san: string; pvSan: string[] } | null;
  motiv: FehlerMotiv | null;
  phase: Phase;
  /** ein bis zwei Sätze, deutsch, Figuren in deutscher Notation */
  text: string;
}

export function uciZug(c: Chess, uci: string): Move | null {
  try {
    return c.move({ from: uci.slice(0, 2), to: uci.slice(2, 4), ...(uci[4] ? { promotion: uci[4] } : {}) });
  } catch {
    return null;
  }
}

/** UCI-Variante → SAN (bricht beim ersten ungültigen Zug ab) */
export function pvSan(fen: string, pv: string[], max = 8): string[] {
  const c = new Chess(fen);
  const aus: string[] = [];
  for (const u of pv.slice(0, max)) {
    const m = uciZug(c, u);
    if (!m) break;
    aus.push(m.san);
  }
  return aus;
}

/** „12. Sf3 Lxf3 13. gxf3“ (deutsche Figuren) */
export function varianteText(fen: string, san: string[]): string {
  const c = new Chess(fen);
  let nr = c.moveNumber();
  let weiss = c.turn() === 'w';
  const t: string[] = [];
  san.forEach((s, i) => {
    if (weiss) t.push(`${nr}. ${sanDeutsch(s)}`);
    else t.push(i === 0 ? `${nr}… ${sanDeutsch(s)}` : sanDeutsch(s));
    if (!weiss) nr++;
    weiss = !weiss;
  });
  return t.join(' ');
}

function wertNach(c: Chess, analyse: EngineAnalyse | null, mover: Color): SchachWert {
  if (c.isCheckmate()) return { matt: mover === 'w' ? 1 : -1 };
  if (c.isDraw() || c.isStalemate()) return { cp: 0 };
  return analyse?.zeilen[0]?.wert ?? { cp: 0 };
}

/**
 * Urteil über den Zug `uci` in der Stellung `fenVorher`. `vorher` = Analyse der Stellung VOR dem Zug (MultiPV, beste zuerst),
 * `nachher` = Analyse NACH dem Zug (die Engine spielt dort für den Gegner). Fehlt `nachher` und ist der Zug unter den
 * Zeilen von `vorher`, gilt dessen Wert.
 */
export function zugBeurteilen(fenVorher: string, uci: string, vorher: EngineAnalyse, nachher: EngineAnalyse | null): ZugUrteil | null {
  const c = new Chess(fenVorher);
  const farbe = c.turn();
  const ph = phase(c);
  const m = uciZug(c, uci);
  if (!m) return null;
  const besteZeile = vorher.zeilen[0];
  const eigeneZeile = vorher.zeilen.find((z) => z.zug === uci);
  const wVorher = besteZeile?.wert ?? { cp: 0 };
  const wNachher = nachher || !eigeneZeile ? wertNach(c, nachher, farbe) : eigeneZeile.wert;
  const v = verlust(wVorher, wNachher, farbe);
  const warBester = !!besteZeile && (besteZeile.zug === uci || (!!eigeneZeile && v < 0.5));
  const einstufung = besteZeile ? einstufen({ vorher: wVorher, nachher: wNachher, farbe, warBester }) : 'gut';
  const bester = besteZeile ? { uci: besteZeile.zug, san: pvSan(fenVorher, [besteZeile.zug])[0] ?? besteZeile.zug, pvSan: pvSan(fenVorher, besteZeile.pv, 6) } : null;
  const nachFen = c.fen();
  const antwortZeile = nachher?.zeilen[0];
  const antwort = antwortZeile && !c.isGameOver() ? { uci: antwortZeile.zug, san: pvSan(nachFen, [antwortZeile.zug])[0] ?? antwortZeile.zug, pvSan: pvSan(nachFen, antwortZeile.pv, 6) } : null;

  let motiv: FehlerMotiv | null = null;
  let grund = '';
  const schlecht = einstufung === 'fehler' || einstufung === 'patzer' || einstufung === 'ungenau';
  if (schlecht) {
    const a = { fenVorher, nachFen, farbe, zug: m, wVorher, wNachher, bester, antwort, besterPv: besteZeile?.pv ?? [], antwortPv: antwortZeile?.pv ?? [] };
    let r = motivBestimmen(a);
    // E286: Jede genannte Figur muss auf ihrem Feld stehen, sonst der neutrale Satz mit der Variante.
    if (!satzPruefen(r.grund, [fenVorher, nachFen])) r = stellungsGrund(a);
    motiv = r.motiv;
    grund = `${schachHinweis(fenVorher, m, bester)}${r.grund}`;
  }
  const prozent = Math.round(v);
  const sanDe = sanDeutsch(m.san);
  let text: string;
  if (einstufung === 'bester') text = `${sanDe} – der beste Zug.`;
  else if (einstufung === 'gut') text = `${sanDe} – gut${bester && bester.uci !== uci ? ` (am stärksten war ${sanDeutsch(bester.san)})` : ''}.`;
  else text = `${EINSTUFUNG_TEXT[einstufung]} (−${prozent} %): ${grund}${bester && bester.uci !== uci ? ` Besser war ${sanDeutsch(bester.san)}.` : ''}`.replace(/\s+/g, ' ').trim();
  return {
    uci,
    san: m.san,
    farbe,
    einstufung,
    verlust: Math.round(v * 10) / 10,
    genauigkeit: Math.round(zugGenauigkeit(v)),
    vorher: wVorher,
    nachher: wNachher,
    gewinnchanceVorher: Math.round(gewinnchance(wVorher, farbe)),
    gewinnchanceNachher: Math.round(gewinnchance(wNachher, farbe)),
    bester,
    antwort,
    motiv,
    phase: ph,
    text,
  };
}

interface MotivEingabe {
  fenVorher: string;
  nachFen: string;
  farbe: Color;
  zug: Move;
  wVorher: SchachWert;
  wNachher: SchachWert;
  bester: ZugUrteil['bester'];
  antwort: ZugUrteil['antwort'];
  /** E286: Varianten als UCI – Motive werden gegen sie geprüft (gewinnt es wirklich Material?) */
  besterPv: string[];
  antwortPv: string[];
}

/** Material aus Sicht von `farbe` (eigenes minus gegnerisches) */
function bilanz(c: Chess, farbe: Color): number {
  const m = material(c);
  return farbe === 'w' ? m.w - m.b : m.b - m.w;
}

/**
 * E286: Materialänderung aus Sicht von `farbe`, wenn die Variante `pv` ab `fen` gespielt wird. Gezählt wird nach einer
 * geraden Zahl von Halbzügen (höchstens `max`), damit ein Schlagzug am Ende nicht ohne das Zurückschlagen zählt.
 */
export function materialNachPv(fen: string, pv: string[], farbe: Color, max = 8): number {
  const c = new Chess(fen);
  const start = bilanz(c, farbe);
  let gerade = start;
  for (let i = 0; i < Math.min(pv.length, max); i++) {
    if (!uciZug(c, pv[i]!)) break;
    if (i % 2 === 1 || c.isCheckmate()) gerade = bilanz(c, farbe);
  }
  return gerade - start;
}

/** E286: Stand der Spieler im Schach? Dann sagen, wer Schach gibt und welche Züge es abwehren (aus chess.js, nichts erfunden). */
export function schachHinweis(fenVorher: string, gespielt: Move, bester: ZugUrteil['bester']): string {
  const c = new Chess(fenVorher);
  if (!c.inCheck()) return '';
  const farbe = c.turn();
  const k = c.board().flat().find((x) => x?.type === 'k' && x.color === farbe);
  if (!k) return '';
  const gegner: Color = farbe === 'w' ? 'b' : 'w';
  const geber = c.attackers(k.square, gegner).map((s) => `${FIGUR_NAME[c.get(s)!.type]} ${s}`);
  const abwehr = c.moves().map(sanDeutsch);
  const wer = geber.length ? ` (${geber.join(' und ')})` : '';
  const besterDe = bester ? sanDeutsch(bester.san) : null;
  const gespieltDe = sanDeutsch(gespielt.san);
  if (abwehr.length <= 6) {
    const liste = abwehr.length === 1 ? `nur ${abwehr[0]} wehrt es ab` : `${abwehr.slice(0, -1).join(', ')} und ${abwehr[abwehr.length - 1]} wehren es ab`;
    return `Du standst im Schach${wer} – ${liste}. `;
  }
  if (besterDe && besterDe !== gespieltDe) return `Du standst im Schach${wer} – auch ${besterDe} wehrt es ab. `;
  return `Du standst im Schach${wer}. `;
}

/**
 * E286: Selbstprüfung eines Satzes – jede genannte Figur mit Feld („Läufer c5“) muss in einer der Stellungen dort stehen.
 * Sätze kommen aus Code, aber so fällt ein Fehler in den Regeln auf, statt Leif etwas Falsches zu erzählen.
 */
export function satzPruefen(text: string, fens: string[]): boolean {
  const name = Object.fromEntries(Object.entries(FIGUR_NAME).map(([k, v]) => [v, k as PieceSymbol])) as Record<string, PieceSymbol>;
  const bretter = fens.map((f) => new Chess(f));
  for (const t of text.matchAll(/\b(König|Dame|Turm|Läufer|Springer|Bauer) ([a-h][1-8])\b/g)) {
    const typ = name[t[1]!];
    const feld = t[2] as Square;
    if (!bretter.some((c) => c.get(feld)?.type === typ)) return false;
  }
  return true;
}

function stellungsGrund(a: MotivEingabe): { motiv: FehlerMotiv; grund: string } {
  const sanDe = sanDeutsch(a.zug.san);
  const plan = a.bester ? ` Die Engine will: ${varianteText(a.fenVorher, a.bester.pvSan.slice(0, 4))}.` : '';
  return { motiv: 'stellung', grund: `${sanDe} verschlechtert deine Stellung, ohne dass sofort Material verloren geht.${plan}` };
}

function motivBestimmen(a: MotivEingabe): { motiv: FehlerMotiv; grund: string } {
  const { farbe } = a;
  const gegnerMatt = (w: SchachWert) => w.matt !== undefined && (farbe === 'w' ? w.matt < 0 : w.matt > 0);
  const eigenesMatt = (w: SchachWert) => w.matt !== undefined && (farbe === 'w' ? w.matt > 0 : w.matt < 0);
  const sanDe = sanDeutsch(a.zug.san);
  if (gegnerMatt(a.wNachher) && !gegnerMatt(a.wVorher)) {
    const n = Math.abs(a.wNachher.matt!);
    return { motiv: 'matt_zugelassen', grund: `Nach ${sanDe} setzt dein Gegner ${n === 1 ? 'sofort' : `in ${n} Zügen`} matt${a.antwort ? ` (${varianteText(a.nachFen, a.antwort.pvSan.slice(0, Math.min(5, 2 * n - 1)))})` : ''}.` };
  }
  if (eigenesMatt(a.wVorher) && !eigenesMatt(a.wNachher) && a.bester) {
    const n = Math.abs(a.wVorher.matt!);
    return { motiv: 'matt_verpasst', grund: `Du hattest Matt in ${n}: ${varianteText(a.fenVorher, a.bester.pvSan.slice(0, 2 * n - 1))}.` };
  }
  // E286: Was die Varianten an Material bringen (gerade Zahl Halbzüge, also nach dem Zurückschlagen)
  const verlorenNachAntwort = a.antwort ? -materialNachPv(a.nachFen, a.antwortPv, farbe) : 0;
  const gewinnBester = a.bester ? materialNachPv(a.fenVorher, a.besterPv, farbe) : 0;
  const gewinnGespielt = materialNachPv(a.fenVorher, [a.zug.from + a.zug.to + (a.zug.promotion ?? ''), ...a.antwortPv], farbe, 9);
  // Was macht der Gegner jetzt?
  if (a.antwort && verlorenNachAntwort >= 2) {
    const c = new Chess(a.nachFen);
    const r = uciZug(c, a.antwort.uci);
    if (r?.captured && FIGUR_WERT[r.captured] >= 3) {
      const zurueck = new Chess(a.nachFen);
      const gedeckt = zurueck.attackers(r.to as Square, farbe).length > 0;
      const gewinnt = !gedeckt || FIGUR_WERT[r.captured] > FIGUR_WERT[r.piece];
      if (gewinnt) {
        const eigene = r.to === a.zug.to;
        return {
          motiv: 'figur_haengt',
          grund: `Nach ${sanDe} schlägt dein Gegner mit ${sanDeutsch(r.san)} ${deine(r.captured, true)}${eigene ? ', den du gerade gezogen hast' : ` auf ${r.to}`}${gedeckt ? ' – das Zurückschlagen lohnt sich nicht' : ' – er ist ungedeckt'}.`,
        };
      }
    }
    if (r) {
      const g = gabelVon(c, r.to as Square);
      if (g && g.ziele.length >= 2 && (g.ziele.some((z) => z.figur === 'k') || g.ziele.every((z) => FIGUR_WERT[z.figur] >= 3)))
        return { motiv: 'gabel_zugelassen', grund: `Nach ${sanDe} kommt ${sanDeutsch(r.san)} mit einer Gabel auf ${g.ziele.map((z) => `${FIGUR_NAME[z.figur]} ${z.feld}`).join(' und ')}.` };
    }
  }
  // Was hätte der beste Zug gebracht?
  // Material weg nach der Antwort, ohne dass ein Motiv oben passt – die Variante sagt, wie
  if (a.antwort && verlorenNachAntwort >= 2)
    return { motiv: 'figur_haengt', grund: `Nach ${sanDe} verlierst du Material: ${varianteText(a.nachFen, a.antwort.pvSan.slice(0, 4))}.` };
  // Was hätte der beste Zug gebracht? Nur, wenn seine Variante wirklich mehr Material bringt als der gespielte Zug.
  if (a.bester && gewinnBester >= 2 && gewinnBester - gewinnGespielt >= 2) {
    const c = new Chess(a.fenVorher);
    const b = uciZug(c, a.bester.uci);
    const weiter = varianteText(a.fenVorher, a.bester.pvSan.slice(0, 4));
    if (b?.captured && FIGUR_WERT[b.captured] >= 3) return { motiv: 'schlagen_verpasst', grund: `Du hättest mit ${sanDeutsch(b.san)} ${seine(b.captured, true)} gewinnen können.` };
    if (b) {
      const g = gabelVon(c, b.to as Square);
      if (g && g.ziele.length >= 2)
        return { motiv: 'gabel_verpasst', grund: `${sanDeutsch(b.san)} hätte ${g.ziele.map((z) => `${FIGUR_NAME[z.figur]} ${z.feld}`).join(' und ')} zugleich angegriffen – das gewinnt Material (${weiter}).` };
      return { motiv: 'schlagen_verpasst', grund: `${sanDeutsch(b.san)}${b.san.includes('+') ? ' mit Schach' : ''} hätte Material gewonnen: ${weiter}.` };
    }
  }
  // Fesselung: Der gezogene Stein war gefesselt bzw. die Antwort fesselt
  if (a.antwort) {
    const c = new Chess(a.nachFen);
    const r = uciZug(c, a.antwort.uci);
    if (r && ['b', 'r', 'q'].includes(r.piece)) {
      const vorher = new Chess(a.nachFen);
      const davor = fesselZahl(vorher, farbe);
      const danach = fesselZahl(c, farbe);
      if (danach > davor) return { motiv: 'fesselung', grund: `Nach ${sanDe} fesselt ${sanDeutsch(r.san)} eine deiner Figuren.` };
    }
  }
  // Königssicherheit: Bauernzug vor dem eigenen (rochierten) König
  if (a.zug.piece === 'p') {
    const c = new Chess(a.fenVorher);
    const k = c.board().flat().find((x) => x?.type === 'k' && x.color === farbe);
    if (k && Math.abs('abcdefgh'.indexOf(k.square[0]!) - 'abcdefgh'.indexOf(a.zug.from[0]!)) <= 1 && 'abcdefgh'.indexOf(k.square[0]!) !== 3 && 'abcdefgh'.indexOf(k.square[0]!) !== 4)
      return { motiv: 'koenigssicherheit', grund: `${sanDe} schwächt die Bauern vor deinem König.` };
  }
  return stellungsGrund(a);
}

function fesselZahl(c: Chess, farbe: Color): number {
  return fesselungen(c, farbe).length;
}

export interface Tipp {
  stufe: 1 | 2 | 3 | 4;
  text: string;
  /** Pfeil/Markierung fürs Brett (ab Stufe 2) */
  feld?: Square;
  pfeil?: { von: Square; nach: Square };
}

/**
 * Gestufte Tipps zum besten Zug: 1 = Motiv („Da ist eine Gabel“), 2 = welche Figur, 3 = wohin, 4 = der Zug.
 */
export function tipps(fen: string, analyse: EngineAnalyse): Tipp[] {
  const z = analyse.zeilen[0];
  if (!z) return [];
  const c = new Chess(fen);
  const farbe = c.turn();
  const vorherDrohungen = drohungen(c);
  const m = uciZug(c, z.zug);
  if (!m) return [];
  const eigenesMatt = z.wert.matt !== undefined && (farbe === 'w' ? z.wert.matt > 0 : z.wert.matt < 0);
  let motiv: string;
  if (c.isCheckmate()) motiv = 'Hier gibt es ein Matt in einem Zug!';
  else if (eigenesMatt) motiv = `Hier gibt es ein Matt in ${Math.abs(z.wert.matt!)} Zügen – suche nach Schachgeboten.`;
  else if (m.captured && FIGUR_WERT[m.captured] >= FIGUR_WERT[m.piece]) motiv = 'Du kannst Material gewinnen – schau, was ungedeckt oder zu schwach gedeckt ist.';
  else if (m.captured) motiv = 'Ein Schlagzug bringt hier etwas.';
  else if (gabelVon(c, m.to as Square)) motiv = 'Achte auf einen Doppelangriff (Gabel).';
  else if (vorherDrohungen.length && vorherDrohungen[0]!.gewinn >= 2) motiv = 'Dein Gegner droht etwas – kümmere dich zuerst darum.';
  else if (c.inCheck()) motiv = 'Ein Schach bringt dich weiter.';
  else if (m.flags.includes('k') || m.flags.includes('q')) motiv = 'Denk an die Sicherheit deines Königs.';
  else if (m.piece === 'p') motiv = 'Ein Bauernzug ist hier gut – Raum oder Felder für deine Figuren.';
  else motiv = 'Kein Taktik-Schlag: Verbessere eine Figur, die gerade wenig tut.';
  return [
    { stufe: 1, text: motiv },
    { stufe: 2, text: `Die Figur: ${deine(m.piece as PieceSymbol)} auf ${m.from}.`, feld: m.from as Square },
    { stufe: 3, text: `${deine(m.piece as PieceSymbol).replace(/^dein(e)? /, (x) => x.charAt(0).toUpperCase() + x.slice(1))} zieht nach ${m.to}.`, pfeil: { von: m.from as Square, nach: m.to as Square } },
    { stufe: 4, text: `Der Zug: ${sanDeutsch(m.san)}. Danach etwa: ${varianteText(fen, pvSan(fen, z.pv, 5))}.`, pfeil: { von: m.from as Square, nach: m.to as Square } },
  ];
}
