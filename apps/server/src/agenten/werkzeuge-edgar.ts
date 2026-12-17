import { z } from 'zod';
import type { EdgeKartenDaten } from '@dorf/shared';
import type { WerkzeugAufrufErgebnis, WerkzeugDefinition } from './werkzeuge.js';

/**
 * E296 – Edgars Werkzeuge (Leifs Ansprechpartner im Edge-Fenster). Nur sein Dauer-Chat bekommt sie: die WerkzeugKiste
 * reicht sie nur weiter, wenn der Dienst einen Edgar-Kontext gesetzt hat (rolle = assistent).
 *
 * - zeigen: legt eine Karte in seinen Chat und stellt sie groß auf die Bühne. Eine Karte ist nur ein VERWEIS (Pfad, Art,
 *   Filter) – die App zeichnet sie live aus dem, was das Dorf ohnehin hat (Timer ticken, To-dos lassen sich abhaken).
 * - rathaus_auftrag: Größeres geht als Schreibtisch-Aufgabe an den Bürgermeister (eigener Chat im Rathaus, dort Helfer/Pläne).
 *   Ist sie fertig, meldet das Dorf es in Edgars Chat (genau einmal).
 * - edgar_merken: sein eigenes Gedächtnis (Rathaus/edgar/memory.md), ganze neue Fassung, alte ins Archiv.
 */
export type EdgarWerkzeug = 'zeigen' | 'rathaus_auftrag' | 'edgar_merken';
/** E308: ein Gedächtnis für beide Edgars (Edge-Fenster im Dorf und Programm am PC) – früher gedaechtnis.md */
export const EDGAR_GEDAECHTNIS = 'Rathaus/edgar/memory.md';
/** E308: Persönlichkeit – nur Leif schreibt sie; die Sicherheitsregeln setzt der Code danach */
export const EDGAR_PERSOENLICHKEIT = 'Rathaus/edgar/personality.md';
export const EDGAR_GEDAECHTNIS_ALT = 'Rathaus/edgar/gedaechtnis.md';
export const MAX_EDGAR_GEDAECHTNIS = 12_000;

export interface EdgarHandler {
  zeigen(k: { chatId: string; laufId: string }, titel: string, daten: EdgeKartenDaten): Promise<{ id: string }>;
  auftrag(k: { chatId: string; laufId: string }, a: { titel: string; auftrag: string; fremd: boolean }): Promise<{ schreibtischId: string; chatId?: string }>;
  merken(inhalt: string): Promise<{ archiv: string | null }>;
}

const Reihe = z.object({ name: z.string().min(1).max(40), werte: z.array(z.object({ x: z.coerce.string().min(1).max(30), y: z.number().finite() })).min(1).max(60) });

/** Karten-Daten, wie Edgar sie angeben darf (aufgabe legt nur rathaus_auftrag an) */
export const ZeigenEingabe = z.object({
  titel: z.string().min(1).max(120),
  art: z.enum(['datei', 'tafel', 'kirchturm', 'todos', 'termine', 'heute', 'wetter', 'diagramm', 'noten', 'depot', 'karteikarten', 'freigaben', 'chat']),
  pfad: z.string().max(500).optional(),
  seite: z.number().int().min(1).max(5000).optional(),
  text: z.string().max(20_000).optional(),
  filter: z.enum(['heute', 'offen', 'wichtig', 'projekt']).optional(),
  projekt: z.string().max(80).optional(),
  bereich: z.enum(['heute', 'morgen', 'woche']).optional(),
  form: z.enum(['balken', 'linie']).optional(),
  einheit: z.string().max(20).optional(),
  reihen: z.array(Reihe).min(1).max(6).optional(),
  chat_id: z.string().max(80).optional(),
});

/** Eingabe → Kartendaten; wirft mit einem Satz, den Edgar versteht */
export function kartenDaten(e: z.infer<typeof ZeigenEingabe>): EdgeKartenDaten {
  const fehlt = (f: string) => {
    throw new Error(`Für art „${e.art}“ fehlt „${f}“.`);
  };
  switch (e.art) {
    case 'datei':
      return { art: 'datei', pfad: e.pfad ?? fehlt('pfad'), ...(e.seite ? { seite: e.seite } : {}) };
    case 'tafel':
      return { art: 'tafel', text: e.text?.trim() ? e.text : fehlt('text') };
    case 'todos':
      if (e.filter === 'projekt' && !e.projekt?.trim()) fehlt('projekt');
      return { art: 'todos', filter: e.filter ?? 'heute', ...(e.filter === 'projekt' ? { projekt: e.projekt!.trim() } : {}) };
    case 'termine':
      return { art: 'termine', bereich: e.bereich ?? 'heute' };
    case 'diagramm':
      return { art: 'diagramm', form: e.form ?? 'balken', reihen: e.reihen ?? fehlt('reihen'), ...(e.einheit ? { einheit: e.einheit } : {}) };
    case 'chat':
      return { art: 'chat', chatId: e.chat_id ?? fehlt('chat_id') };
    default:
      return { art: e.art };
  }
}

export const EDGAR_DEFINITIONEN: Record<EdgarWerkzeug, WerkzeugDefinition> = {
  zeigen: {
    name: 'zeigen',
    description:
      'Zeigt Leif etwas im Edge-Fenster: legt eine Karte in den Chat und stellt sie groß auf die Bühne (rechts bzw. oben). Nutze es immer, wenn du über etwas Sichtbares sprichst – ein Dokument, einen Timer, To-dos, Termine, Zahlen. ' +
      'Arten: datei (pfad im Vault, optional seite – PDF, Bild, Text, Word …), tafel (text: Markdown mit Formeln $…$/$$…$$, Tabellen, Listen – für Erklärungen, Rechenwege, Vergleiche, Entwürfe zum Ansehen), ' +
      'kirchturm (laufende Timer/Wecker/Pomodoro – erst stellen, dann zeigen), todos (filter heute|offen|wichtig|projekt + projekt), termine (bereich heute|morgen|woche), heute (Mein Tag), wetter, ' +
      'diagramm (form balken|linie, einheit, reihen: [{name, werte: [{x, y}]}]), noten, depot, karteikarten (lernen), freigaben (was auf Leifs Ja wartet), chat (chat_id eines Chats im Dorf). ' +
      'Die Karte bleibt live (Timer ticken, Häkchen wirken sofort). Ein kurzer titel ist Pflicht. Im Text deiner Antwort die Karte nicht noch einmal ausschreiben.',
    input_schema: {
      type: 'object',
      properties: {
        titel: { type: 'string', description: 'kurz, z. B. „Skript Analysis – Seite 12“' },
        art: { type: 'string', enum: ['datei', 'tafel', 'kirchturm', 'todos', 'termine', 'heute', 'wetter', 'diagramm', 'noten', 'depot', 'karteikarten', 'freigaben', 'chat'] },
        pfad: { type: 'string' },
        seite: { type: 'integer' },
        text: { type: 'string' },
        filter: { type: 'string', enum: ['heute', 'offen', 'wichtig', 'projekt'] },
        projekt: { type: 'string' },
        bereich: { type: 'string', enum: ['heute', 'morgen', 'woche'] },
        form: { type: 'string', enum: ['balken', 'linie'] },
        einheit: { type: 'string' },
        reihen: { type: 'array', items: { type: 'object', properties: { name: { type: 'string' }, werte: { type: 'array', items: { type: 'object', properties: { x: { type: 'string' }, y: { type: 'number' } }, required: ['x', 'y'], additionalProperties: false } } }, required: ['name', 'werte'], additionalProperties: false } },
        chat_id: { type: 'string' },
      },
      required: ['titel', 'art'],
      additionalProperties: false,
    },
  },
  rathaus_auftrag: {
    name: 'rathaus_auftrag',
    description:
      'Gibt eine größere Arbeit ans Rathaus: Der Bürgermeister bekommt sie als Aufgabe auf seinen Schreibtisch und arbeitet sie in einem eigenen Chat ab (mit Helfern, Plänen, Rechenraum, Dateien). ' +
      'Nimm das für alles, was länger dauert oder ins Dorf gehört (Lernzettel, Recherche, Abgabe, Dokument erzeugen, Moodle durchsehen, Mail mit Recherche). Kurzes machst du selbst. ' +
      'auftrag = vollständig und selbsterklärend (Ziel, Quellen/Pfade, was am Ende vorliegen soll) – der Bürgermeister sieht euer Gespräch nicht. Im Chat erscheint eine Karte mit dem Stand; ist er fertig, meldet dir das Dorf das Ergebnis.',
    input_schema: {
      type: 'object',
      properties: { titel: { type: 'string', description: 'kurz, für die Karte' }, auftrag: { type: 'string' } },
      required: ['titel', 'auftrag'],
      additionalProperties: false,
    },
  },
  edgar_merken: {
    name: 'edgar_merken',
    description: `Ersetzt dein Gedächtnis (${EDGAR_GEDAECHTNIS}) durch die ganze neue Fassung – was du über Leif, seine Vorlieben und eure Absprachen wissen willst (höchstens ${MAX_EDGAR_GEDAECHTNIS} Zeichen, knapp halten, Altes zusammenfassen). Die alte Fassung kommt ins Archiv.`,
    input_schema: { type: 'object', properties: { inhalt: { type: 'string' } }, required: ['inhalt'], additionalProperties: false },
  },
};

export function istEdgar(name: string): name is EdgarWerkzeug {
  return name === 'zeigen' || name === 'rathaus_auftrag' || name === 'edgar_merken';
}

export interface EdgarUmgebung {
  edgar?: EdgarHandler;
  k: { chatId: string; laufId: string };
  /** hat dieser Lauf schon Fremdes gelesen? (dann geht der Auftrag nur als Fremdinhalt ans Rathaus) */
  fremd: () => boolean;
  log: (werkzeug: string, eingabe: unknown, ergebnis: string, erlaubt: boolean, pfad?: string, art?: string) => void;
}

export async function edgarAufrufen(name: EdgarWerkzeug, eingabe: unknown, u: EdgarUmgebung): Promise<WerkzeugAufrufErgebnis> {
  const nein = (t: string) => {
    u.log(name, eingabe, t, false);
    return { ok: false, text: t };
  };
  if (!u.edgar) return nein('Dieses Werkzeug hat nur Edgar im Edge-Fenster.');
  switch (name) {
    case 'zeigen': {
      const p = ZeigenEingabe.safeParse(eingabe);
      if (!p.success) return nein(`Ungültige Eingabe: ${p.error.issues.map((i) => `${i.path.join('.')}: ${i.message}`).join('; ')}`);
      let daten: EdgeKartenDaten;
      try {
        daten = kartenDaten(p.data);
      } catch (e) {
        return nein((e as Error).message);
      }
      try {
        const r = await u.edgar.zeigen(u.k, p.data.titel, daten);
        u.log(name, eingabe, `Karte ${r.id} (${daten.art})`, true, daten.art === 'datei' ? daten.pfad : undefined);
        return { ok: true, text: `Leif sieht jetzt „${p.data.titel}“ groß auf dem Edge.` };
      } catch (e) {
        return nein((e as Error).message);
      }
    }
    case 'rathaus_auftrag': {
      const p = z.object({ titel: z.string().min(1).max(120), auftrag: z.string().min(10).max(20_000) }).safeParse(eingabe);
      if (!p.success) return nein('Ungültige Eingabe: titel (kurz) und auftrag (mindestens 10 Zeichen) angeben.');
      try {
        const r = await u.edgar.auftrag(u.k, { ...p.data, fremd: u.fremd() });
        u.log(name, { titel: p.data.titel }, `Schreibtisch ${r.schreibtischId}`, true, undefined, 'freigabe');
        return { ok: true, text: `Der Bürgermeister hat „${p.data.titel}“ auf dem Schreibtisch${r.chatId ? ' und arbeitet daran' : ''}. Du bekommst Bescheid, wenn er fertig ist – nicht darauf warten.` };
      } catch (e) {
        return nein((e as Error).message);
      }
    }
    case 'edgar_merken': {
      const p = z.object({ inhalt: z.string().min(1) }).safeParse(eingabe);
      if (!p.success) return nein('Ungültige Eingabe: inhalt fehlt.');
      if (p.data.inhalt.length > MAX_EDGAR_GEDAECHTNIS) return nein(`Zu lang (${p.data.inhalt.length} Zeichen, höchstens ${MAX_EDGAR_GEDAECHTNIS}). Fasse zusammen.`);
      try {
        const r = await u.edgar.merken(p.data.inhalt);
        u.log(name, { zeichen: p.data.inhalt.length }, 'Gedächtnis aktualisiert', true, EDGAR_GEDAECHTNIS, 'geschrieben');
        return { ok: true, text: `Gemerkt. Alte Fassung: ${r.archiv ?? '(es gab noch keine)'}.` };
      } catch (e) {
        return nein((e as Error).message);
      }
    }
  }
}
