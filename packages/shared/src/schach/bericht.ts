import { Chess, type Color, type Move, type Square } from 'chess.js';
import { gewinnchance, partieGenauigkeit, verlust, type EngineAnalyse, type SchachWert } from './bewertung.js';
import { materialNachPv, pvSan, satzPruefen, uciZug, varianteText, zugBeurteilen, type ZugUrteil } from './erklaeren.js';
import { drohungen, FIGUR_AKK, FIGUR_NAME, FIGUR_WERT, haengend, sanDeutsch, type Phase } from './fakten.js';

/**
 * E288 – Spielbericht nach der Partie: jeder Zug BEIDER Seiten eingestuft und erklärt, nur aus Engine + Stellungs-Code.
 * Baut auf zugBeurteilen (E279/E286) auf; dessen fünf Stufen (Fehlerkatalog, Rätsel) bleiben unverändert. Hier kommen
 * Brillant, Stark, Exzellent, Buch und Verpasst dazu – jede Klasse mit einer festen, nachprüfbaren Regel.
 */

export type BerichtKlasse = 'brillant' | 'stark' | 'bester' | 'exzellent' | 'gut' | 'buch' | 'ungenau' | 'verpasst' | 'fehler' | 'patzer';

/** Reihenfolge für Tabellen (gut → schlecht) */
export const BERICHT_KLASSEN: readonly BerichtKlasse[] = ['brillant', 'stark', 'bester', 'exzellent', 'gut', 'buch', 'ungenau', 'verpasst', 'fehler', 'patzer'];

export const KLASSE_TEXT: Record<BerichtKlasse, string> = {
  brillant: 'Brillant',
  stark: 'Stark',
  bester: 'Bester Zug',
  exzellent: 'Exzellent',
  gut: 'Gut',
  buch: 'Buchzug',
  ungenau: 'Ungenau',
  verpasst: 'Verpasst',
  fehler: 'Fehler',
  patzer: 'Patzer',
};
/** Kurzzeichen für Zugliste und Brett (übliche Schach-Zeichen, wo es sie gibt) */
export const KLASSE_ZEICHEN: Record<BerichtKlasse, string> = {
  brillant: '!!',
  stark: '!',
  bester: '★',
  exzellent: '✓',
  gut: '✓',
  buch: '📖',
  ungenau: '?!',
  verpasst: '✕',
  fehler: '?',
  patzer: '??',
};
/** PGN-NAG: $1 !, $2 ?, $3 !!, $4 ??, $6 ?! */
export const KLASSE_NAG: Partial<Record<BerichtKlasse, string>> = { brillant: '$3', stark: '$1', ungenau: '$6', verpasst: '$2', fehler: '$2', patzer: '$4' };
export const KLASSE_SCHLECHT: ReadonlySet<BerichtKlasse> = new Set(['ungenau', 'verpasst', 'fehler', 'patzer']);

/** Schwellen (Prozentpunkte Gewinnchance) – in ENTSCHEIDUNGEN E288 begründet */
export const BERICHT_SCHWELLEN = {
  /** Exzellent: Verlust unter 2 Punkten */
  exzellent: 2,
  /** Stark: der zweitbeste Zug hätte mindestens so viel gekostet */
  einzigerZug: 10,
  /** Brillant: Opfer von mindestens 2 Bauerneinheiten, danach noch ≥ 50 % und vorher höchstens 90 % */
  opfer: 2,
  brillantMin: 50,
  brillantVorherMax: 90,
  /** Verpasst: der Gegner hat davor mindestens so viel verloren */
  gegnerFehler: 10,
  /** Buch: so viele Meister-Partien mit dem Zug */
  buchPartien: 3,
} as const;

export interface BerichtZug {
  klasse: BerichtKlasse;
  /** ein bis drei Sätze, deutsch, aus Leifs Sicht („du“ bzw. „dein Gegner“) */
  text: string;
  /** Verlust an Gewinnchance (Prozentpunkte) der ziehenden Seite */
  verlust: number;
  /** Gewinnchance der ziehenden Seite nach dem Zug (0–100) */
  chance: number;
  besterSan: string | null;
  besterUci: string | null;
  /** beste Variante ab der Stellung vor dem Zug (SAN, englisch, ≤ 12) */
  pvSan: string[];
  /** Bewertung nach dem Zug (Sicht von Weiß) */
  wert: SchachWert;
  phase: Phase;
}

export interface BerichtEingabe {
  fenVorher: string;
  uci: string;
  vorher: EngineAnalyse;
  /** Analyse nach dem Zug (null, wenn die Partie danach vorbei ist) */
  nachher: EngineAnalyse | null;
  /** Leifs Farbe – bestimmt „du“ oder „dein Gegner“ */
  ich: Color;
  /** Zug steht in der Meister-Datenbank */
  buch?: boolean;
  /** Verlust des vorigen Zugs (der anderen Seite) – für „Verpasst“ */
  vorigerVerlust?: number | null;
  /** Gewinnchance der ziehenden Seite VOR dem vorigen Zug des Gegners – für „Verpasst“ */
  chanceVorVorigem?: number | null;
}

const runden = (x: number) => Math.round(x * 10) / 10;

/** Was der Zug selbst tut (Fakten aus chess.js): schlägt, Schach, Rochade, Umwandlung – neutral formuliert */
function zugFakten(fenVorher: string, m: Move): string[] {
  const aus: string[] = [];
  if (m.flags.includes('k') || m.flags.includes('q')) aus.push(m.flags.includes('k') ? 'rochiert kurz' : 'rochiert lang');
  if (m.captured) aus.push(`schlägt ${m.captured === 'q' ? 'die Dame' : `den ${FIGUR_AKK[m.captured]}`} auf ${m.to}`);
  if (m.promotion) aus.push(`wandelt in ${m.promotion === 'q' ? 'eine Dame' : `einen ${FIGUR_NAME[m.promotion]}`} um`);
  const c = new Chess(fenVorher);
  uciZug(c, m.from + m.to + (m.promotion ?? ''));
  if (c.isCheckmate()) aus.push('setzt matt');
  else if (c.inCheck()) aus.push('gibt Schach');
  else {
    // Was droht der Zug? (Nullzug-Drohungen der Seite, die gerade gezogen hat)
    const d = drohungen(c).filter((x) => x.art === 'matt' || x.gewinn >= 2)[0];
    if (d) aus.push(d.art === 'matt' ? `droht ${sanDeutsch(d.san)} mit Matt` : `droht ${sanDeutsch(d.san)}`);
  }
  return aus;
}

function aufzaehlen(t: string[]): string {
  if (t.length <= 1) return t[0] ?? '';
  return `${t.slice(0, -1).join(', ')} und ${t[t.length - 1]}`;
}

/** Ist der Zug ein Opfer? Neu hängende eigene Figur (≥ 2 Einheiten mehr als vorher) oder Materialminus nach der Antwort der Engine. */
function opfer(e: BerichtEingabe, m: Move, farbe: Color): { feld: Square; figur: Move['piece'] } | null {
  const vor = new Chess(e.fenVorher);
  const nach = new Chess(e.fenVorher);
  uciZug(nach, e.uci);
  if (nach.isCheckmate()) return null;
  const wertHaengend = (c: Chess) => haengend(c, farbe).reduce((s, h) => s + FIGUR_WERT[h.figur], 0);
  const neu = haengend(nach, farbe).filter((h) => FIGUR_WERT[h.figur] >= 3)[0];
  const gewinnDurchSchlagen = m.captured ? FIGUR_WERT[m.captured] : 0;
  if (neu && wertHaengend(nach) - wertHaengend(vor) - gewinnDurchSchlagen >= BERICHT_SCHWELLEN.opfer) return { feld: neu.feld, figur: neu.figur };
  const antwort = e.nachher?.zeilen[0]?.pv ?? [];
  if (antwort.length && materialNachPv(e.fenVorher, [e.uci, ...antwort], farbe, 2) <= -BERICHT_SCHWELLEN.opfer) {
    const geschlagen = uciZug(new Chess(nach.fen()), antwort[0]!);
    if (geschlagen?.captured && geschlagen.captured !== 'p') return { feld: geschlagen.to as Square, figur: geschlagen.captured };
  }
  return null;
}

/**
 * Bericht für einen Zug. Gibt null zurück, wenn der Zug in der Stellung nicht möglich ist. Texte sind geprüft
 * (satzPruefen): Jede genannte Figur mit Feld steht wirklich dort – sonst der neutrale Satz mit der Variante.
 */
export function berichtZug(e: BerichtEingabe): BerichtZug | null {
  const u = zugBeurteilen(e.fenVorher, e.uci, e.vorher, e.nachher);
  if (!u) return null;
  const c = new Chess(e.fenVorher);
  const farbe = c.turn();
  const ichZiehe = farbe === e.ich;
  const m = uciZug(c, e.uci)!;
  const nachFen = c.fen();
  const sanDe = sanDeutsch(u.san);
  const v = u.verlust;
  const besterUci = u.bester?.uci ?? null;
  const besterSan = u.bester?.san ?? null;
  const pv = u.bester?.pvSan.slice(0, 12) ?? [];
  const variante = (san: string[], fen = e.fenVorher) => varianteText(fen, san.slice(0, 6));
  const fakten = zugFakten(e.fenVorher, m);
  const tutSatz = fakten.length ? ` Er ${aufzaehlen(fakten)}.` : '';

  // ---- Klasse ----
  let klasse: BerichtKlasse;
  const zweite = e.vorher.zeilen[1];
  const einzig = !!zweite && u.einstufung === 'bester' && new Chess(e.fenVorher).moves().length > 1 && verlust(e.vorher.zeilen[0]!.wert, zweite.wert, farbe) >= BERICHT_SCHWELLEN.einzigerZug;
  const verpasst =
    (u.einstufung === 'fehler' || u.einstufung === 'patzer') &&
    (e.vorigerVerlust ?? 0) >= BERICHT_SCHWELLEN.gegnerFehler &&
    e.chanceVorVorigem !== null &&
    e.chanceVorVorigem !== undefined &&
    u.gewinnchanceNachher >= e.chanceVorVorigem - 2;
  const geopfert = v < BERICHT_SCHWELLEN.exzellent ? opfer(e, m, farbe) : null;
  if (e.buch && v < 5) klasse = 'buch';
  else if (geopfert && u.gewinnchanceNachher >= BERICHT_SCHWELLEN.brillantMin && u.gewinnchanceVorher <= BERICHT_SCHWELLEN.brillantVorherMax) klasse = 'brillant';
  else if (einzig) klasse = 'stark';
  else if (verpasst) klasse = 'verpasst';
  else if (u.einstufung === 'bester') klasse = 'bester';
  else if (u.einstufung === 'gut') klasse = v < BERICHT_SCHWELLEN.exzellent ? 'exzellent' : 'gut';
  else klasse = u.einstufung;

  // ---- Text ----
  const Wer = ichZiehe ? 'Du' : 'Dein Gegner';
  const besserText = besterSan && besterUci !== e.uci ? ` Am stärksten war ${sanDeutsch(besterSan)}${pv.length > 1 ? ` (${variante(pv)})` : ''}.` : '';
  let text: string;
  switch (klasse) {
    case 'buch':
      text = `${sanDe} – ein Buchzug: So spielen es auch Meister.`;
      break;
    case 'brillant': {
      const fig = geopfert!;
      const was = `${FIGUR_NAME[fig.figur]} ${fig.feld}`;
      text = `${sanDe} – ein starkes Opfer: ${Wer} ${ichZiehe ? 'gibst' : 'gibt'} den ${was} her, und es lohnt sich trotzdem${pv.length > 1 ? ` (${variante(pv)})` : ''}.`;
      if (!satzPruefen(text, [e.fenVorher, nachFen])) text = `${sanDe} – ein starkes Opfer, das sich lohnt${pv.length > 1 ? ` (${variante(pv)})` : ''}.`;
      break;
    }
    case 'stark': {
      const zweiterSan = zweite ? pvSan(e.fenVorher, [zweite.zug])[0] : undefined;
      text = `${sanDe} – der einzige gute Zug hier.${tutSatz} Alles andere${zweiterSan ? ` (selbst ${sanDeutsch(zweiterSan)})` : ''} hätte die Stellung deutlich verschlechtert.`;
      break;
    }
    case 'bester':
      text = `${sanDe} – der beste Zug.${tutSatz}`;
      break;
    case 'exzellent':
      text = `${sanDe} – sehr gut, fast so stark wie der beste Zug.${tutSatz}${besserText}`;
      break;
    case 'gut':
      text = `${sanDe} – ein solider Zug.${tutSatz}${besserText}`;
      break;
    case 'verpasst': {
      const gewinn = besterUci ? materialNachPv(e.fenVorher, u.bester!.pvSan.length ? pvUci(e.fenVorher, u.bester!.pvSan) : [besterUci], farbe) : 0;
      const material = gewinn >= 2 ? ` – das hätte etwa ${gewinn} Bauerneinheiten Material gebracht` : '';
      text = ichZiehe
        ? `Verpasst: Nach dem Fehler deines Gegners hättest du mit ${besterSan ? sanDeutsch(besterSan) : 'dem besten Zug'} klar besser gestanden${material}${pv.length > 1 ? ` (${variante(pv)})` : ''}. ${sanDe} lässt die Chance liegen.`
        : `Dein Gegner nutzt deinen Fehler nicht: ${besterSan ? sanDeutsch(besterSan) : 'Der beste Zug'} wäre viel stärker gewesen${material}${pv.length > 1 ? ` (${variante(pv)})` : ''}.`;
      break;
    }
    default: {
      // Ungenau/Fehler/Patzer: Leifs Züge mit dem geprüften Urteilstext (E286), Züge des Gegners aus seiner Sicht + wie Leif ihn bestraft
      if (ichZiehe) text = u.text;
      else {
        const strafe = strafeText(e, u, nachFen);
        text = `${KLASSE_TEXT[klasse]} (−${Math.round(v)} %): ${sanDe} war schwächer als ${besterSan ? sanDeutsch(besterSan) : 'der beste Zug'}.${strafe}`;
      }
    }
  }
  if (!satzPruefen(text, [e.fenVorher, nachFen])) text = `${sanDe} – ${KLASSE_TEXT[klasse].toLowerCase()}.${besserText}`;
  return {
    klasse,
    text: text.replace(/\s+/g, ' ').trim(),
    verlust: runden(v),
    chance: u.gewinnchanceNachher,
    besterSan,
    besterUci,
    pvSan: pv,
    wert: u.nachher,
    phase: u.phase,
  };
}

/** SAN-Variante → UCI (für materialNachPv) */
function pvUci(fen: string, san: string[]): string[] {
  const c = new Chess(fen);
  const aus: string[] = [];
  for (const s of san) {
    try {
      const m = c.move(s);
      aus.push(m.from + m.to + (m.promotion ?? ''));
    } catch {
      break;
    }
  }
  return aus;
}

/** Nach einem schwachen Zug des Gegners: Was kann Leif jetzt? (beste Antwort laut Engine, mit Material, wenn es welches bringt) */
function strafeText(e: BerichtEingabe, u: ZugUrteil, nachFen: string): string {
  const a = u.antwort;
  if (!a) return '';
  const ich = e.ich;
  const gewinn = materialNachPv(nachFen, e.nachher?.zeilen[0]?.pv ?? [a.uci], ich);
  const mehr = gewinn >= 2 ? `, das gewinnt Material` : '';
  return ` Jetzt bist du dran: ${sanDeutsch(a.san)}${mehr} (${varianteText(nachFen, a.pvSan.slice(0, 5))}).`;
}

export interface BerichtGesamt {
  /** Genauigkeit je Seite (Mittel der Zug-Genauigkeiten, ohne Buchzüge) */
  genauigkeit: Record<Color, number | null>;
  /** Genauigkeit je Seite und Phase */
  phasen: Record<Color, Record<Phase, number | null>>;
  /** Anzahl je Klasse und Seite */
  zahlen: Record<Color, Record<BerichtKlasse, number>>;
}

const leer = (): Record<BerichtKlasse, number> => Object.fromEntries(BERICHT_KLASSEN.map((k) => [k, 0])) as Record<BerichtKlasse, number>;

/** Zusammenfassung über alle Züge (farbe = ziehende Seite) */
export function berichtZusammenfassen(zuege: { farbe: Color; bericht: Pick<BerichtZug, 'klasse' | 'verlust' | 'phase'> }[]): BerichtGesamt {
  const g: BerichtGesamt = {
    genauigkeit: { w: null, b: null },
    phasen: { w: { eroeffnung: null, mittelspiel: null, endspiel: null }, b: { eroeffnung: null, mittelspiel: null, endspiel: null } },
    zahlen: { w: leer(), b: leer() },
  };
  for (const f of ['w', 'b'] as const) {
    const eigene = zuege.filter((z) => z.farbe === f);
    for (const z of eigene) g.zahlen[f][z.bericht.klasse]++;
    const gezaehlt = eigene.filter((z) => z.bericht.klasse !== 'buch');
    g.genauigkeit[f] = partieGenauigkeit(gezaehlt.map((z) => z.bericht.verlust));
    for (const p of ['eroeffnung', 'mittelspiel', 'endspiel'] as const) g.phasen[f][p] = partieGenauigkeit(gezaehlt.filter((z) => z.bericht.phase === p).map((z) => z.bericht.verlust));
  }
  return g;
}

/** Gewinnchance der Seite `farbe` aus einem Wert (für „Verpasst“ in der Schleife) */
export function chanceFuer(w: SchachWert, farbe: Color): number {
  return Math.round(gewinnchance(w, farbe));
}
