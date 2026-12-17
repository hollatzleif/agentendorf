// E309: Edgar ist ein eigenes Programm (Edgar.exe) – das Dorf startet es nur. Im Agentendorf-Programm übernimmt das der
// Befehl edge_fenster (startet die installierte Edgar.exe); im Browser geht es zu Einstellungen → Edgar & Geräte.
import { edgeFensterProgramm, istProgramm } from './desktop';

/** Am PC? (Maus/Trackpad mit Hover – Handy und Tablet bekommen den Knopf nicht) */
export const amPc = () => typeof matchMedia === 'function' && matchMedia('(hover: hover) and (pointer: fine)').matches;

/** Wo Leif Edgar einrichtet */
export const EDGAR_EINRICHTEN = '/einstellungen?bereich=geraete#edgar';

/**
 * Edgar starten oder nach vorn holen. Gibt einen Hinweis zurück (oder null, wenn Edgar startet) und ob Leif besser zur
 * Einrichtung geht.
 */
export async function edgarOeffnen(): Promise<{ hinweis: string | null; einrichten: boolean }> {
  if (istProgramm()) {
    const r = await edgeFensterProgramm();
    if (r === null) return { hinweis: null, einrichten: false };
    if (r !== 'alt') return { hinweis: r, einrichten: /nicht installiert/.test(r) };
  }
  return { hinweis: 'Edgar ist ein eigenes Programm für Windows – hier steht, wie du ihn installierst.', einrichten: true };
}
