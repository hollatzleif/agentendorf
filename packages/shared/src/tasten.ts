/**
 * E261 – Tastenkürzel (auch Maustasten). Ein Kürzel ist ein Text:
 *   „Mod+K“ (Mod = Strg, am Mac ⌘), „Alt+Shift+T“, „F“, „g h“ (Folge: erst g, dann h),
 *   „Maus4“/„Maus5“ (Seitentasten Zurück/Vor), „Maus3“ (Mitte), „Mod+RadHoch“/„Alt+RadRunter“ (Mausrad mit Taste).
 * Die Belegung speichert nur Abweichungen vom Standard: Befehl → Liste der Kürzel ([] = keins).
 */
export type Tastenbelegung = Record<string, string[]>;
export const MAX_KUERZEL_JE_BEFEHL = 3;
export const MAX_BELEGUNG = 3000;

const MODS = ['Mod', 'Ctrl', 'Alt', 'Shift', 'Meta'] as const;
const TASTE = /^(?:[A-Za-z0-9]|F(?:[1-9]|1[0-9]|2[0-4])|Maus[345]|RadHoch|RadRunter|Pfeil(?:Hoch|Runter|Links|Rechts)|Enter|Escape|Tab|Leertaste|Entf|Rueck|Pos1|Ende|BildHoch|BildRunter|Einfg|[+\-=.,;/\\[\]'`#<?!§$%&()*~^])$/;

/** „Mod+Shift+K“ → Zusatztasten + Taste („Mod++“ = Plus-Taste) */
export function schrittZerlegen(s: string): { mods: string[]; taste: string } {
  if (s === '+') return { mods: [], taste: '+' };
  if (s.endsWith('++')) return { mods: s.slice(0, -2).split('+').filter(Boolean), taste: '+' };
  const t = s.split('+');
  return { mods: t.slice(0, -1), taste: t.at(-1) ?? '' };
}

/** prüft ein Kürzel (auch Folgen aus bis zu 3 Schritten); null = gültig, sonst der Grund */
export function kuerzelPruefen(k: string): string | null {
  if (!k || k.length > 40) return 'Leer oder zu lang.';
  const schritte = k.split(' ');
  if (schritte.length > 3) return 'Höchstens 3 Schritte.';
  for (const s of schritte) {
    const { mods, taste } = schrittZerlegen(s);
    if (!TASTE.test(taste)) return `Unbekannte Taste „${taste}“.`;
    if (mods.some((m) => !(MODS as readonly string[]).includes(m))) return `Unbekannte Zusatztaste in „${s}“.`;
    if (new Set(mods).size !== mods.length) return `Doppelte Zusatztaste in „${s}“.`;
    if (schritte.length > 1 && /^(Maus|Rad)/.test(taste)) return 'Maustasten nicht in Folgen.';
  }
  return null;
}

/** Kombinationen, die der Browser (nicht das Programm) für sich behält – Warnung in den Einstellungen */
export const BROWSER_BEHAELT = new Set(['Mod+W', 'Mod+T', 'Mod+N', 'Mod+Shift+T', 'Mod+Shift+N', 'Mod+Shift+W', 'Mod+Tab', 'Mod+Shift+Tab', 'Mod+L', 'Mod+Q', 'Alt+F4', 'Mod+R', 'Mod+Shift+R', 'F5', 'F11', 'F12']);
