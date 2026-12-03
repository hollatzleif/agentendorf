/**
 * E266 – Ein Eingang für alles: der Code rät ohne KI (sofort, kostenlos), was ein Text ist. Leif kann jede Wahl ändern.
 *   todo    – Standard für Kurzes („Zahnpasta kaufen“, „bis Fr Referat“)
 *   termin  – Datum/Wochentag UND Uhrzeit („morgen 14 Uhr Zahnarzt“)
 *   notiz   – Gedanke/Idee/Langes ohne Handlungsaufforderung („Idee: …“, „Notiz: …“)
 *   auftrag – Arbeit für den Bürgermeister (Frage, „recherchier …“, „schreib … Mail“, „fass … zusammen“)
 * Ein Präfix („todo:“, „termin:“, „notiz:“, „auftrag:“/„bm:“) entscheidet immer und wird entfernt.
 */
export const EINGANG_ARTEN = ['todo', 'termin', 'notiz', 'auftrag'] as const;
export type EingangArt = (typeof EINGANG_ARTEN)[number];

export interface EingangVorschlag {
  art: EingangArt;
  /** Text ohne Präfix */
  text: string;
  /** kurz, warum – zeigt die App unter dem Feld */
  grund: string;
}

const PRAEFIX: [RegExp, EingangArt][] = [
  [/^(?:todo|to-do|aufgabe)\s*[:>]\s*/i, 'todo'],
  [/^(?:termin|kalender)\s*[:>]\s*/i, 'termin'],
  [/^(?:notiz|idee|gedanke|merken)\s*[:>]\s*/i, 'notiz'],
  [/^(?:auftrag|bm|bürgermeister|buergermeister|frag|@bm)\s*[:>]\s*/i, 'auftrag'],
];

const DATUM = /\b(?:heute|morgen|übermorgen|uebermorgen|mo|di|mi|do|fr|sa|so|montag|dienstag|mittwoch|donnerstag|freitag|samstag|sonntag|nächsten?|naechsten?|in \d+ tagen)\b|\b\d{1,2}\.\d{1,2}\.?/i;
const UHRZEIT = /\b\d{1,2}[:.]\d{2}\b|\b\d{1,2}\s?uhr\b|\b\d{1,2}\s?-\s?\d{1,2}\s?uhr\b/i;
// Verben, mit denen Leif Arbeit abgibt (Imperativ am Anfang, auch „kannst du …“) – nicht „lesen/planen/sortieren“,
// das schreibt Leif oft als eigenes To-do
const AUFTRAG =
  /^(?:bitte\s+)?(?:kannst du|könntest du|koenntest du|recherchier\w*|analysier\w*|suche?|finde?|schreibe?|entwirf|formuliere?|fasse?|erkläre?|erklaere?|vergleiche?|übersetze?|uebersetze?|erstelle?|prüfe?|pruefe?|zeige?|mach mir|hilf|beantworte?|überlege?|ueberlege?|bereite? \S+ vor)(?=\s|$|[,:!.])/i;
const FRAGEWORT = /^(?:was|wie|wann|wo|wer|warum|wieso|weshalb|welche[rsmn]?|gibt es|ist|sind|hat|haben|soll|sollte|lohnt)\b/i;
const NOTIZ = /^(?:idee|gedanke|beobachtung|erkenntnis|merke?|notiz|fun fact|zitat)\b/i;

export function eingangEinordnen(roh: string): EingangVorschlag {
  let text = roh.trim();
  for (const [re, art] of PRAEFIX) {
    const m = re.exec(text);
    if (m) return { art, text: text.slice(m[0].length).trim(), grund: 'Präfix' };
  }
  text = text.replace(/\s+/g, ' ');
  if (AUFTRAG.test(text)) return { art: 'auftrag', text: roh.trim(), grund: 'klingt nach Arbeit für den Bürgermeister' };
  if (text.endsWith('?') || FRAGEWORT.test(text)) return { art: 'auftrag', text: roh.trim(), grund: 'Frage → Bürgermeister' };
  if (DATUM.test(text) && UHRZEIT.test(text)) return { art: 'termin', text: roh.trim(), grund: 'Datum und Uhrzeit' };
  if (NOTIZ.test(text)) return { art: 'notiz', text: roh.trim(), grund: 'Gedanke/Idee' };
  if (text.length > 160 || roh.includes('\n')) return { art: 'notiz', text: roh.trim(), grund: 'langer Text' };
  return { art: 'todo', text: roh.trim(), grund: 'kurz → To-do' };
}

// ---- Auftrags-Vorlagen ----------------------------------------------------------------------

export interface AuftragsVorlage {
  id: string;
  titel: string;
  /** Text mit Platzhaltern in geschweiften Klammern: „Fass {datei} in 5 Punkten zusammen“ */
  text: string;
}
export const MAX_VORLAGEN = 50;

/** Platzhalter in Reihenfolge, ohne Doppelte */
export function platzhalter(text: string): string[] {
  return [...new Set([...text.matchAll(/\{([^{}\n]{1,40})\}/g)].map((m) => m[1]!.trim()).filter(Boolean))];
}

export function vorlageFuellen(text: string, werte: Record<string, string>): string {
  return text.replace(/\{([^{}\n]{1,40})\}/g, (ganz, n: string) => {
    const w = werte[n.trim()];
    return w !== undefined && w.trim() ? w.trim() : ganz;
  });
}

export interface VorlagenVorschlag {
  text: string;
  anzahl: number;
  beispiele: string[];
}

const woerter = (t: string) => t.trim().split(/\s+/).filter(Boolean);
const norm = (w: string) => w.toLowerCase().replace(/[^\p{L}\p{N}]/gu, '');

/**
 * Wiederkehrende Aufträge (gleiche ersten 2 Wörter, ≥ min Mal) → Vorschlag: gemeinsamer Anfang + „{details}“,
 * oder der Text selbst, wenn er jedes Mal gleich war. texte: neueste zuerst. Schon vorhandene Vorlagen (gleicher Anfang)
 * werden nicht noch einmal vorgeschlagen.
 */
export function vorlagenVorschlaege(texte: string[], vorhanden: string[] = [], min = 3): VorlagenVorschlag[] {
  const kopf = (t: string) => woerter(t).slice(0, 2).map(norm).filter(Boolean).join(' ');
  const gruppen = new Map<string, string[]>();
  for (const t of texte) {
    const w = woerter(t);
    if (w.length < 2 || t.length > 1000) continue;
    const k = kopf(t);
    if (!k) continue;
    gruppen.set(k, [...(gruppen.get(k) ?? []), t.trim()]);
  }
  const schon = new Set(vorhanden.map((v) => kopf(v.replace(/\{[^}]*\}/g, ''))));
  const aus: VorlagenVorschlag[] = [];
  for (const [k, g] of gruppen) {
    if (g.length < min || schon.has(k)) continue;
    const listen = g.map(woerter);
    let n = 0;
    while (listen.every((l) => l[n] !== undefined && norm(l[n]!) === norm(listen[0]![n]!))) n++;
    const gleich = g.every((t) => t === g[0]);
    const text = gleich ? g[0]! : `${listen[0]!.slice(0, n).join(' ')} {details}`;
    aus.push({ text, anzahl: g.length, beispiele: g.slice(0, 3) });
  }
  return aus.sort((a, b) => b.anzahl - a.anzahl).slice(0, 10);
}
