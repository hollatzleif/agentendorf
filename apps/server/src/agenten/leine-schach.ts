/**
 * E279 – Schach-Werkzeuge (Namen; Ausführung in werkzeuge-schach.ts). Nur lesen und rechnen: Stellung auswerten (Engine +
 * Stellungs-Code), einen Zug prüfen, Partien und Fehlerkatalog lesen. Bekommen: Aktionen mit `werkzeuge: [schach]`
 * (Trainer im Schachhaus) und der Bürgermeister. Damit nennt der Trainer nur Züge, die die Engine wirklich geprüft hat.
 */
export const SCHACH_WERKZEUGE = ['schach_stellung', 'schach_zug_pruefen', 'schach_partien', 'schach_fehler'] as const;
export type SchachWerkzeug = (typeof SCHACH_WERKZEUGE)[number];

export function istSchach(name: string): name is SchachWerkzeug {
  return (SCHACH_WERKZEUGE as readonly string[]).includes(name);
}
