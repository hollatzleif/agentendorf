// E296: Das Edge-Fenster öffnen (Corsair Xeneon Edge, 2560 × 720 quer oder 720 × 2560 hochkant).
// Im Programm sucht Tauri den Bildschirm; im Browser hilft die Window Management API (getScreenDetails), sonst ein
// normales Popup, das Leif selbst auf den Edge zieht. Dazu der Kanal zwischen Edge-Fenster und Hauptfenster.
import { edgeBildschirm, type EdgeKartenDaten } from '@dorf/shared';
import { edgeFensterProgramm, istProgramm } from '../programm/desktop';

interface ScreenDetailed {
  left: number;
  top: number;
  availLeft?: number;
  availTop?: number;
  width: number;
  height: number;
  availWidth?: number;
  availHeight?: number;
  devicePixelRatio?: number;
}

/** Am PC? (Maus/Trackpad mit Hover – Handy und Tablet bekommen den Knopf nicht) */
export const amPc = () => typeof matchMedia === 'function' && matchMedia('(hover: hover) and (pointer: fine)').matches;

/**
 * Öffnet das Edge-Fenster (oder holt es nach vorn). Gibt einen Hinweis für Leif zurück oder null.
 */
export async function edgeFensterOeffnen(): Promise<string | null> {
  if (istProgramm()) {
    const r = await edgeFensterProgramm();
    if (r === null) return null;
    if (r !== 'alt') return `Das Edge-Fenster ließ sich nicht öffnen: ${r}`;
    // alte Programmversion: wie im Browser weiter
  }
  let ziel: ScreenDetailed | null = null;
  const w = window as unknown as { getScreenDetails?: () => Promise<{ screens: ScreenDetailed[] }> };
  if (typeof w.getScreenDetails === 'function') {
    try {
      const d = await w.getScreenDetails();
      const i = edgeBildschirm(d.screens.map((s) => ({ width: s.width, height: s.height, dpr: s.devicePixelRatio ?? 1 })));
      if (i !== null) ziel = d.screens[i] ?? null;
    } catch {
      // Leif hat die Fensterverwaltung nicht erlaubt – dann eben ohne Platzierung
    }
  }
  const lage = ziel
    ? `left=${ziel.availLeft ?? ziel.left},top=${ziel.availTop ?? ziel.top},width=${ziel.availWidth ?? ziel.width},height=${ziel.availHeight ?? ziel.height}`
    : 'width=1280,height=360';
  const f = window.open('/edge', 'dorf-edge', `popup=yes,${lage}`);
  if (!f) return 'Der Browser hat das Fenster blockiert – Popups für das Dorf erlauben.';
  f.focus();
  return ziel ? null : 'Zieh das Fenster auf den Edge und schalte Vollbild ein (F11). Tipp: Mit dem Desktop-Programm passiert das von selbst.';
}

// ---- Kanal Edge-Fenster ↔ Hauptfenster --------------------------------------------------------------------------
const KANAL = 'dorf-edge';
type Botschaft = { typ: 'oeffnen'; pfad: string };

/** Edge-Fenster: im Hauptfenster eine Seite öffnen */
export function imHauptfensterOeffnen(pfad: string) {
  if (!pfad.startsWith('/') || pfad.startsWith('//')) return;
  try {
    const k = new BroadcastChannel(KANAL);
    k.postMessage({ typ: 'oeffnen', pfad } satisfies Botschaft);
    k.close();
  } catch {
    window.open(pfad, '_blank');
  }
}

/** Hauptfenster: auf das Edge-Fenster hören */
export function edgeKanalHoeren(navigieren: (pfad: string) => void): () => void {
  if (typeof BroadcastChannel === 'undefined') return () => {};
  const k = new BroadcastChannel(KANAL);
  k.onmessage = (e: MessageEvent<Botschaft>) => {
    const b = e.data;
    if (b?.typ === 'oeffnen' && typeof b.pfad === 'string' && b.pfad.startsWith('/') && !b.pfad.startsWith('//') && !b.pfad.startsWith('/edge')) {
      navigieren(b.pfad);
      window.focus();
    }
  };
  return () => k.close();
}

/** Wohin „Im Hauptfenster öffnen“ führt – null, wenn es dort nichts Größeres gibt */
export function hauptfensterPfad(d: EdgeKartenDaten): string | null {
  switch (d.art) {
    case 'datei':
      return `/lesen?pfad=${encodeURIComponent(d.pfad)}`;
    case 'chat':
      return `/chats/${encodeURIComponent(d.chatId)}`;
    case 'aufgabe':
      return d.chatId ? `/chats/${encodeURIComponent(d.chatId)}` : null;
    case 'heute':
    case 'todos':
    case 'termine':
    case 'wetter':
    case 'kirchturm':
      return '/heute';
    case 'freigaben':
      return '/wartet';
    case 'noten':
    case 'karteikarten':
      return '/gebaeude/Uni';
    case 'depot':
      return '/gebaeude/Boerse';
    default:
      return null;
  }
}

/** Knopf/Befehl „Edge-Fenster öffnen“: Hinweise als kurze Meldung */
export async function edgeFensterMitHinweis() {
  const hinweis = await edgeFensterOeffnen();
  if (hinweis) window.dispatchEvent(new CustomEvent('dorf:meldung', { detail: hinweis }));
}
