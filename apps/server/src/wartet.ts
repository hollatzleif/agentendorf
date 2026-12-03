import type { TodoInfo, WartetAuf } from '@dorf/shared';
import type { AgentenDienst } from './agenten/dienst.js';
import type { TodoDienst } from './todos.js';
import type { Uhr } from './uhr.js';
import { tagIn } from './zeit.js';

/**
 * E265: „Wartet auf dich“ – Freigaben, Rückfragen, neue Ergebnisse (ungelesen/fehlgeschlagen) und heute fällige oder
 * überfällige To-dos. Nur Fakten aus vorhandenen Diensten, keine KI. Was Leif erledigt (entscheidet, antwortet, ansieht,
 * abhakt, verschiebt), fällt von selbst heraus.
 */
export async function wartetAuf(o: { agenten: AgentenDienst; todos?: TodoDienst; uhr: Uhr }): Promise<WartetAuf> {
  const heute = tagIn(o.uhr.jetzt());
  const freigaben = o.agenten.freigaben
    .liste('offen')
    .map((f) => ({ id: f.id, titel: f.titel, art: f.art, gebaeude: f.gebaeude, erstellt: f.erstellt, ...(f.chatId ? { chatId: f.chatId } : {}) }));
  const rueckfragen = o.agenten.rueckfragenOffen();
  // eine Rückfrage steht schon oben – derselbe Chat nicht noch einmal als Ergebnis
  const mitFrage = new Set(rueckfragen.map((r) => r.chatId));
  const ergebnisse = o.agenten.ergebnisseNeu().filter((e) => !mitFrage.has(e.chatId));
  const todos: TodoInfo[] = o.todos ? await o.todos.liste() : [];
  const faellig = todos
    .filter((t) => !t.erledigt && t.faellig && t.faellig <= heute)
    .sort((a, b) => Number(!!b.wichtig) - Number(!!a.wichtig) || a.faellig!.localeCompare(b.faellig!))
    .slice(0, 30)
    .map((t) => ({
      pfad: t.pfad,
      version: t.version,
      titel: t.titel,
      faellig: t.faellig!,
      ueberfaellig: t.faellig! < heute,
      ...(t.wichtig ? { wichtig: true } : {}),
      ...(t.wartet ? { wartet: t.wartet } : {}),
    }));
  return { gesamt: freigaben.length + rueckfragen.length + ergebnisse.length + faellig.length, freigaben, rueckfragen, ergebnisse, faellig };
}
