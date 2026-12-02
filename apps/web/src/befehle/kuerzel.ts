// E261: Ereignisse → Kürzel-Text („Mod+Shift+K“, „Maus4“, „Alt+RadHoch“) und Anzeige („Strg+⇧+K“ / „⌘⇧K“)
import { schrittZerlegen } from '@dorf/shared';

export const istMac = typeof navigator !== 'undefined' && /Mac|iPhone|iPad/.test(navigator.platform || navigator.userAgent);

const SONDER: Record<string, string> = {
  ArrowUp: 'PfeilHoch',
  ArrowDown: 'PfeilRunter',
  ArrowLeft: 'PfeilLinks',
  ArrowRight: 'PfeilRechts',
  ' ': 'Leertaste',
  Delete: 'Entf',
  Backspace: 'Rueck',
  Home: 'Pos1',
  End: 'Ende',
  PageUp: 'BildHoch',
  PageDown: 'BildRunter',
  Insert: 'Einfg',
  Enter: 'Enter',
  Escape: 'Escape',
  Tab: 'Tab',
};
const NUR_ZUSATZ = new Set(['Shift', 'Control', 'Alt', 'Meta', 'AltGraph', 'CapsLock', 'OS', 'Fn']);

function mods(e: { ctrlKey: boolean; metaKey: boolean; altKey: boolean; shiftKey: boolean }, shiftZaehlt: boolean) {
  const m: string[] = [];
  if (istMac ? e.metaKey : e.ctrlKey) m.push('Mod');
  if (istMac && e.ctrlKey) m.push('Ctrl');
  if (e.altKey) m.push('Alt');
  if (e.shiftKey && shiftZaehlt) m.push('Shift');
  if (!istMac && e.metaKey) m.push('Meta');
  return m;
}

/** Tastendruck → ein Schritt (oder null für reine Zusatztasten) */
export function ausTaste(e: KeyboardEvent): string | null {
  if (NUR_ZUSATZ.has(e.key) || e.isComposing) return null;
  let taste: string;
  let shiftZaehlt = true;
  if (/^[a-zA-Z]$/.test(e.key)) taste = e.key.toUpperCase();
  else if (/^[0-9]$/.test(e.key)) taste = e.key;
  else if (/^Key[A-Z]$/.test(e.code) && (e.altKey || e.metaKey || e.ctrlKey)) taste = e.code.slice(3); // Alt+T am Mac ergibt „†“
  else if (/^Digit[0-9]$/.test(e.code) && (e.altKey || e.metaKey || e.ctrlKey)) taste = e.code.slice(5);
  else if (/^F([1-9]|1[0-9]|2[0-4])$/.test(e.key)) taste = e.key;
  else if (SONDER[e.key]) taste = SONDER[e.key]!;
  else if (e.key.length === 1) {
    // Satzzeichen: das Zeichen selbst trägt die Umschalttaste schon („?“ statt „Shift+ß“)
    taste = e.key;
    shiftZaehlt = false;
  } else return null;
  return [...mods(e, shiftZaehlt), taste].join('+');
}

/** Maustaste (nur Mitte und Seitentasten – links/rechts bleiben, wie sie sind) */
export function ausMaus(e: MouseEvent): string | null {
  const t = e.button === 1 ? 'Maus3' : e.button === 3 ? 'Maus4' : e.button === 4 ? 'Maus5' : null;
  return t ? [...mods(e, true), t].join('+') : null;
}

/** Mausrad – nur mit Zusatztaste (sonst wird ganz normal gescrollt) */
export function ausRad(e: WheelEvent): string | null {
  if (!(e.ctrlKey || e.metaKey || e.altKey || e.shiftKey) || Math.abs(e.deltaY) < 1) return null;
  return [...mods(e, true), e.deltaY < 0 ? 'RadHoch' : 'RadRunter'].join('+');
}

export const hatZusatz = (k: string) => /(^|\+)(Mod|Ctrl|Alt|Meta)\+/.test(k) || /^F\d/.test(k) || /(^|\+)(Maus|Rad)/.test(k);

const ANZEIGE: Record<string, string> = {
  PfeilHoch: '↑',
  PfeilRunter: '↓',
  PfeilLinks: '←',
  PfeilRechts: '→',
  Leertaste: 'Leertaste',
  Rueck: '⌫',
  BildHoch: 'Bild↑',
  BildRunter: 'Bild↓',
  Escape: 'Esc',
  Maus3: 'Mausrad-Klick',
  Maus4: 'Maus Zurück',
  Maus5: 'Maus Vor',
  RadHoch: 'Rad ↑',
  RadRunter: 'Rad ↓',
};
const MOD_ANZEIGE: Record<string, string> = istMac ? { Mod: '⌘', Ctrl: '⌃', Alt: '⌥', Shift: '⇧', Meta: '⌘' } : { Mod: 'Strg', Ctrl: 'Strg', Alt: 'Alt', Shift: '⇧', Meta: 'Win' };

/** für Menschen: „Strg+⇧+K“, „g dann h“ */
export function anzeigen(k: string): string {
  return k
    .split(' ')
    .map((s) => {
      const { mods: m, taste } = schrittZerlegen(s);
      return [...m.map((x) => MOD_ANZEIGE[x] ?? x), ANZEIGE[taste] ?? taste].join(istMac ? '' : '+');
    })
    .join(' dann ');
}
