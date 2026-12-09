import type { SchachWert, ZugEinstufung } from './bewertung.js';
import type { BerichtGesamt, BerichtKlasse } from './bericht.js';
import type { FehlerMotiv } from './erklaeren.js';
import type { Phase } from './fakten.js';

/** E279–E281 – Typen der Schach-Schnittstelle (/api/schach/*) */

export type SchachGegnerArt = 'stockfish' | 'maia';

export interface SchachEinstellungen {
  /** Spielstärke des Stockfish-Gegners (600–2800; ab 1320 geeicht über UCI_Elo, darunter Näherung – E287) */
  elo: number;
  gegner: SchachGegnerArt;
  /** Maia-Stufe (1100–1900, in Hunderter-Schritten) */
  maiaElo: number;
  /** Lernmodus: nach Fehler/Patzer erst „nochmal versuchen“, bevor der Gegner zieht */
  lernmodus: boolean;
  /** Zug-Urteil sofort zeigen (sonst erst in der Nachbesprechung) */
  urteilSofort: boolean;
  /** Bewertungsleiste neben dem Brett */
  leiste: boolean;
  /** E288: Spielbericht nach jeder Partie von selbst erstellen */
  berichtAuto: boolean;
}

export const SCHACH_STANDARD: SchachEinstellungen = { elo: 1000, gegner: 'stockfish', maiaElo: 1100, lernmodus: true, urteilSofort: true, leiste: true, berichtAuto: true };
export const MAIA_STUFEN = [1100, 1200, 1300, 1400, 1500, 1600, 1700, 1800, 1900] as const;

export interface SchachZugUrteilKurz {
  einstufung: ZugEinstufung;
  verlust: number;
  motiv: FehlerMotiv | null;
  besterSan: string | null;
  besterUci: string | null;
  text: string;
}

export interface SchachGespeicherterZug {
  san: string;
  uci: string;
  fenVorher: string;
  /** Gewinnchance für Weiß nach dem Zug (für die Kurve) */
  weissProzent: number | null;
  /** nur Leifs Züge */
  urteil?: SchachZugUrteilKurz;
  /** E288: Spielbericht (beide Seiten, nach der Partie gründlich gerechnet) */
  bericht?: SchachZugBericht;
}

/** E288: Bericht zu einem Zug (gespeichert) */
export interface SchachZugBericht {
  klasse: BerichtKlasse;
  text: string;
  verlust: number;
  /** Gewinnchance der ziehenden Seite nach dem Zug */
  chance: number;
  besterSan: string | null;
  besterUci: string | null;
  pvSan: string[];
  wert: SchachWert;
  phase: Phase;
}

/** E288: Bericht zur ganzen Partie */
export interface SchachPartieBericht extends BerichtGesamt {
  /** Suchtiefe der Analyse */
  tiefe: number;
  /** Buchzüge geprüft (Lichess-Masters erreichbar)? */
  buchGeprueft: boolean;
  erstellt: number;
}

export type SchachErgebnis = '1-0' | '0-1' | '1/2-1/2' | '*';

export interface SchachPartieSpeichern {
  /** vom Gerät vergeben (gleiche Id = dieselbe Partie, wird ersetzt) */
  id: string;
  farbe: 'w' | 'b';
  gegner: string;
  ergebnis: SchachErgebnis;
  grund?: string;
  modus: 'spiel' | 'endspiel';
  startFen?: string;
  zuege: SchachGespeicherterZug[];
  /** E288 */
  bericht?: SchachPartieBericht;
}

export interface SchachPartieInfo {
  id: string;
  erstellt: number;
  pfad: string;
  gegner: string;
  farbe: 'w' | 'b';
  ergebnis: SchachErgebnis;
  zuege: number;
  genauigkeit: number | null;
  ungenau: number;
  fehler: number;
  patzer: number;
  modus: 'spiel' | 'endspiel';
}

export interface SchachFehlerEintrag {
  id: number;
  partieId: string;
  erstellt: number;
  zugNr: number;
  fen: string;
  gespielt: string;
  bester: string;
  besterUci: string;
  verlust: number;
  einstufung: ZugEinstufung;
  motiv: FehlerMotiv;
  phase: Phase;
}

export interface SchachFehlerStatistik {
  partien: number;
  gesamt: number;
  nachMotiv: { motiv: FehlerMotiv; anzahl: number; anteil: number; trend: number }[];
  nachPhase: { phase: Phase; anzahl: number }[];
  letzte: SchachFehlerEintrag[];
  /** die zwei häufigsten Motive der letzten 30 Tage */
  schwaechen: FehlerMotiv[];
}

export type SchachRaetselQuelle = 'lichess' | 'eigen';

export interface SchachRaetsel {
  id: string;
  quelle: SchachRaetselQuelle;
  /** Lichess: Stellung VOR dem Zug des Gegners (zuege[0]); eigen: Stellung, in der Leif am Zug ist */
  fen: string;
  /** UCI-Züge; Lichess: erster Zug = Gegner, danach abwechselnd Lösung/Antwort; eigen: nur der beste Zug */
  zuege: string[];
  rating: number;
  themen: string[];
  /** eigen: worum es ging (Motiv + gespielter Fehler) */
  hinweis?: string;
  motiv?: FehlerMotiv;
}

export interface SchachRaetselStand {
  elo: number;
  versuche: number;
  geloest: number;
  heute: { versuche: number; geloest: number };
  faelligEigene: number;
  eigene: number;
  lichess: number;
  import: { status: 'keine' | 'laeuft' | 'fertig' | 'fehler'; gelesen: number; uebernommen: number; fehler?: string; zeit?: number };
}

export interface SchachEroeffnung {
  eco: string | null;
  name: string | null;
  /** Statistik aus der Lichess-Datenbank (Masters bzw. Lichess-Partien) für die nächsten Züge */
  zuege: { uci: string; san: string; weiss: number; remis: number; schwarz: number; partien: number }[];
  quelle: 'masters' | 'lichess';
}

export interface SchachEndspiel {
  /** aus Sicht der Seite am Zug: win | loss | draw | cursed-win | blessed-loss | maybe-win | maybe-loss | unknown */
  kategorie: string;
  dtz: number | null;
  dtm: number | null;
  zuege: { uci: string; san: string; kategorie: string; dtz: number | null; dtm: number | null }[];
}

export interface SchachRepertoireStellung {
  id: string;
  fen: string;
  /** erwarteter Zug (SAN) */
  san: string;
  uci: string;
  linie: string;
  farbe: 'w' | 'b';
  faellig: number | null;
}

export interface SchachRepertoire {
  pfad: string;
  fehler: string[];
  stellungen: SchachRepertoireStellung[];
  faellig: number;
}
