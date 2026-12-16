// E296: Edgar – Leifs Assistent im Edge-Fenster (eigenes Fenster für den Corsair Xeneon Edge, ein Dauer-Chat).
// Edgar zeigt Dinge als Karten (Werkzeug `zeigen`); eine Karte speichert nur einen Verweis, die App zeichnet sie live.

/** Arten von Karten – jede mit festen Daten (geprüft im Server, edge.ts) */
export const EDGE_KARTEN_ARTEN = [
  'datei', // Vault-Datei (PDF, Bild, Text, Word …), optional an einer Seite
  'tafel', // freier Text von Edgar (Markdown, Formeln, Tabellen)
  'kirchturm', // laufende Timer, Wecker, Pomodoro – tickt live
  'todos', // To-dos (heute, offen, wichtig, ein Projekt)
  'termine', // Termine heute, morgen oder diese Woche
  'heute', // „Mein Tag“ im Überblick
  'wetter', // Wetter für Leifs Ort
  'diagramm', // Zahlen als Balken- oder Liniendiagramm
  'noten', // Notenliste mit Schnitt
  'depot', // Saxo-Depot
  'karteikarten', // Karteikarten lernen
  'freigaben', // was auf Leifs Ja wartet
  'aufgabe', // eine Aufgabe, die Edgar ans Rathaus gegeben hat (Stand live)
  'chat', // ein anderer Chat im Dorf
] as const;
export type EdgeKartenArt = (typeof EDGE_KARTEN_ARTEN)[number];

export interface DiagrammReihe {
  name: string;
  werte: { x: string; y: number }[];
}

export type EdgeKartenDaten =
  | { art: 'datei'; pfad: string; seite?: number }
  | { art: 'tafel'; text: string }
  | { art: 'kirchturm' }
  | { art: 'todos'; filter: 'heute' | 'offen' | 'wichtig' | 'projekt'; projekt?: string }
  | { art: 'termine'; bereich: 'heute' | 'morgen' | 'woche' }
  | { art: 'heute' }
  | { art: 'wetter' }
  | { art: 'diagramm'; form: 'balken' | 'linie'; einheit?: string; reihen: DiagrammReihe[] }
  | { art: 'noten' }
  | { art: 'depot' }
  | { art: 'karteikarten' }
  | { art: 'freigaben' }
  | { art: 'aufgabe'; schreibtischId: string; chatId?: string }
  | { art: 'chat'; chatId: string };

export interface EdgeKarte {
  id: string;
  titel: string;
  daten: EdgeKartenDaten;
  erstellt: string;
  /** vom Lauf (Edgar) oder von Leif (Schnellknopf) */
  von: 'edgar' | 'leif' | 'dorf';
}

export interface EdgeStand {
  chatId: string;
  /** Name der Figur (aus der Aktionsdatei Rathaus/aktionen/edgar.md) */
  name: string;
  /** Karte, die gerade groß auf der Bühne steht */
  buehne: string | null;
  karten: EdgeKarte[];
}

/** Kennung der Meldungen, die das Dorf in Edgars Chat schickt (Aufgabe im Rathaus fertig …) */
export const EDGE_DORF_NACHRICHT = '[Nachricht vom Dorf]';

/** wie im Programm (apps/programm/src-tauri/src/edge.rs): lange Seite ≥ 2,6 × kurze, kurze Seite ≤ 900 Bildpunkte */
export const EDGE_VERHAELTNIS = 2.6;
export const EDGE_KURZ_MAX = 900;

export interface EdgeBildschirmMass {
  width: number;
  height: number;
  /** Bildpunkte je CSS-Pixel */
  dpr: number;
}

/**
 * Welcher Bildschirm ist der Xeneon Edge (2560 × 720)? Der flachste, der die Regeln erfüllt (bei Gleichstand der
 * erste) – große 32:9-Monitore (5120 × 1440, 3840 × 1080) sind es nicht. Sonst null.
 */
export function edgeBildschirm(liste: EdgeBildschirmMass[]): number | null {
  let beste: number | null = null;
  let besteV = 0;
  liste.forEach((b, i) => {
    const lang = Math.max(b.width, b.height) * b.dpr;
    const kurz = Math.min(b.width, b.height) * b.dpr;
    if (kurz <= 0 || kurz > EDGE_KURZ_MAX) return;
    const v = lang / kurz;
    if (v >= EDGE_VERHAELTNIS && v > besteV) {
      beste = i;
      besteV = v;
    }
  });
  return beste;
}
