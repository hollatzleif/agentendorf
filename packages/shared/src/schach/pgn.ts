import { EINSTUFUNG_NAG, type ZugEinstufung } from './bewertung.js';

/**
 * E279 – PGN schreiben (Standard, in jedem Schachprogramm lesbar): Kopf, Züge mit NAG ($2 = ?, $4 = ??, $6 = ?!) und
 * Kommentaren in {…}. Geschweifte Klammern im Kommentar werden ersetzt, damit die Datei gültig bleibt.
 */
export interface PgnZug {
  san: string;
  einstufung?: ZugEinstufung;
  /** E288: NAG direkt (z. B. $3 für !!) – hat Vorrang vor `einstufung` */
  nag?: string;
  kommentar?: string;
  /** E288: Bewertung nach dem Zug (Sicht von Weiß) als [%eval …] im Kommentar – „0.35“ oder „#-3“ */
  eval?: string;
}

export function pgnSchreiben(a: { kopf: Record<string, string>; startFen?: string; zuege: PgnZug[]; ergebnis: string; startZugNr?: number; schwarzBeginnt?: boolean }): string {
  const kopf: Record<string, string> = { Event: 'Schachhaus', Site: 'Agentendorf', ...a.kopf, Result: a.ergebnis };
  if (a.startFen) {
    kopf.SetUp = '1';
    kopf.FEN = a.startFen;
  }
  const zeilen = Object.entries(kopf).map(([k, v]) => `[${k} "${String(v).replace(/["\\]/g, '')}"]`);
  const teile: string[] = [];
  let nr = a.startZugNr ?? 1;
  let weiss = !a.schwarzBeginnt;
  a.zuege.forEach((z, i) => {
    if (weiss) teile.push(`${nr}.`);
    else if (i === 0) teile.push(`${nr}...`);
    teile.push(z.san);
    const nag = z.nag ?? (z.einstufung ? EINSTUFUNG_NAG[z.einstufung] : undefined);
    if (nag) teile.push(nag);
    const text = [z.eval ? `[%eval ${z.eval}]` : '', (z.kommentar ?? '').replace(/[{}[\]]/g, '').replace(/\s+/g, ' ').trim()].filter(Boolean).join(' ');
    if (text) teile.push(`{${text}}`);
    if (!weiss) nr++;
    weiss = !weiss;
    // nach einem Kommentar die Zugnummer für Schwarz wiederholen (PGN-Konvention)
    if (!weiss && (z.kommentar || z.eval) && i < a.zuege.length - 1) teile.push(`${nr}...`);
  });
  teile.push(a.ergebnis);
  // Zeilen auf 80 Zeichen umbrechen
  const umbruch: string[] = [];
  let zeile = '';
  for (const t of teile) {
    if (zeile && zeile.length + 1 + t.length > 80) {
      umbruch.push(zeile);
      zeile = t;
    } else zeile = zeile ? `${zeile} ${t}` : t;
  }
  if (zeile) umbruch.push(zeile);
  return `${zeilen.join('\n')}\n\n${umbruch.join('\n')}\n`;
}
