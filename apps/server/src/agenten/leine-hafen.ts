/**
 * E231 – Hafen-Werkzeuge (Namen und Gruppe; Ausführung in werkzeuge-hafen.ts). Wer sie bekommt: Aktionen mit
 * `werkzeuge: [hafen]`, freie Helfer mit der Fähigkeit „hafen“ und der Bürgermeister. Was es bewusst NICHT gibt:
 * scharf schalten, entschärfen, auszahlen, Wallets/Schlüssel, Leifs Bots löschen, Not-Aus aufheben – das tut nur Leif.
 * hafen_bot_loeschen löscht nur Paper-Bots, die ein Agent selbst angelegt hat (Hafenmeister, E231).
 * hafen_bots_anlegen/hafen_gruppe_status (E278): viele Paper-Bots auf einmal (Gruppe turnier, Markt dex – nie live).
 * hafen_muster (E235) liest den Stand des Muster-Modells und stößt höchstens ein Training an – nichts Scharfes.
 */
export const HAFEN_WERKZEUGE = ['hafen_uebersicht', 'hafen_bot_lesen', 'hafen_bot_anlegen', 'hafen_bot_aendern', 'hafen_bot_status', 'hafen_backtest', 'hafen_bot_loeschen', 'hafen_notaus', 'hafen_muster', 'hafen_vorlagen', 'hafen_lernbot', 'hafen_bots_anlegen', 'hafen_gruppe_status', 'hafen_gruppe_einstellen'] as const;
export type HafenWerkzeug = (typeof HAFEN_WERKZEUGE)[number];

export function istHafen(name: string): name is HafenWerkzeug {
  return (HAFEN_WERKZEUGE as readonly string[]).includes(name);
}
