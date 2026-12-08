// E257: Tabs („Fenster“) im Dorf – mehrere Ansichten offen halten und schnell wechseln.
// Je Gerät gemerkt (localStorage). Der aktive Tab IST die Browser-Adresse; die anderen merken sich ihre Adresse.
// Die zuletzt benutzten Tabs bleiben gemountet (versteckt), damit Entwürfe, Scrollstand und Editor-Inhalt den Wechsel überleben.
import { createContext, useContext, useSyncExternalStore } from 'react';

export interface Tab {
  id: string;
  url: string;
  /** Scrollstand beim Verlassen (Fenster-Scroll gehört allen Tabs) */
  scroll?: number;
}
interface Zustand {
  tabs: Tab[];
  aktiv: string;
  /** zuletzt benutzt zuerst – bestimmt, welche Tabs gemountet bleiben */
  zuletzt: string[];
}

export const MAX_TABS = 12;
export const GEMOUNTET = 6;
const SPEICHER = 'dorf-tabs';
/** diese Seiten werden beim Verlassen abgebaut (eigene globale Tasten, WebGL, Polling) */
const NICHT_HALTEN = [/^\/$/, /^\/atelier/, /^\/schach$/, /^\/codehaus\//, /^\/fokus$/, /^\/schriftprobe$/, /^\/hafen\//];
export const haltbar = (url: string) => !NICHT_HALTEN.some((r) => r.test(new URL(url, location.origin).pathname));

const hier = () => location.pathname + location.search;
const neueId = () => Math.random().toString(36).slice(2, 10);

function laden(): Zustand {
  try {
    const z = JSON.parse(localStorage.getItem(SPEICHER) ?? 'null') as Zustand | null;
    if (z && Array.isArray(z.tabs) && z.tabs.length && z.tabs.every((t) => typeof t.id === 'string' && typeof t.url === 'string' && t.url.startsWith('/'))) {
      const tabs = z.tabs.slice(0, MAX_TABS);
      // die Browser-Adresse gewinnt: sie gehört dem zuletzt aktiven Tab
      const aktiv = tabs.some((t) => t.id === z.aktiv) ? z.aktiv : tabs[0]!.id;
      return { tabs: tabs.map((t) => (t.id === aktiv ? { ...t, url: hier() } : t)), aktiv, zuletzt: [aktiv, ...(z.zuletzt ?? []).filter((x) => x !== aktiv && tabs.some((t) => t.id === x))] };
    }
  } catch {
    /* kaputt → neu */
  }
  const id = neueId();
  return { tabs: [{ id, url: hier() }], aktiv: id, zuletzt: [id] };
}

let zustand: Zustand = laden();
const zuhoerer = new Set<() => void>();
function setzen(z: Zustand) {
  zustand = z;
  try {
    localStorage.setItem(SPEICHER, JSON.stringify({ tabs: z.tabs.map(({ id, url }) => ({ id, url })), aktiv: z.aktiv, zuletzt: z.zuletzt }));
  } catch {
    /* privat */
  }
  zuhoerer.forEach((f) => f());
}
const abonnieren = (f: () => void) => {
  zuhoerer.add(f);
  return () => zuhoerer.delete(f);
};

export function useTabs() {
  return useSyncExternalStore(abonnieren, () => zustand);
}
export const tabsZustand = () => zustand;

/** der Router meldet jede neue Adresse: sie gehört dem aktiven Tab */
export function adresseGeaendert() {
  const url = hier();
  const a = zustand.tabs.find((t) => t.id === zustand.aktiv);
  if (!a || a.url === url) return;
  setzen({ ...zustand, tabs: zustand.tabs.map((t) => (t.id === a.id ? { ...t, url } : t)) });
}

function wechselnZu(id: string, ersetzen = false) {
  const ziel = zustand.tabs.find((t) => t.id === id);
  if (!ziel) return;
  const scroll = window.scrollY;
  const tabs = zustand.tabs.map((t) => (t.id === zustand.aktiv ? { ...t, scroll } : t));
  setzen({ tabs, aktiv: id, zuletzt: [id, ...zustand.zuletzt.filter((x) => x !== id)] });
  if (ziel.url !== hier()) {
    if (ersetzen) history.replaceState(null, '', ziel.url);
    else history.pushState(null, '', ziel.url);
    window.dispatchEvent(new PopStateEvent('popstate'));
  }
  requestAnimationFrame(() => window.scrollTo(0, ziel.scroll ?? 0));
}

export function tabAktivieren(id: string) {
  if (id !== zustand.aktiv) wechselnZu(id);
}

/** neuer Tab mit dieser Adresse; im Hintergrund = aktiver Tab bleibt */
export function neuerTab(url = '/', hintergrund = false) {
  if (zustand.tabs.length >= MAX_TABS) {
    // ältesten nicht aktiven Tab ersetzen wäre überraschend – lieber im aktiven Tab öffnen
    window.dispatchEvent(new CustomEvent('dorf:meldung', { detail: `Höchstens ${MAX_TABS} Tabs – schließ erst einen.` }));
    return null;
  }
  const id = neueId();
  const i = zustand.tabs.findIndex((t) => t.id === zustand.aktiv);
  const tabs = [...zustand.tabs];
  tabs.splice(i + 1, 0, { id, url });
  if (hintergrund) {
    setzen({ ...zustand, tabs, zuletzt: [...zustand.zuletzt.slice(0, 1), id, ...zustand.zuletzt.slice(1)] });
  } else {
    setzen({ ...zustand, tabs });
    wechselnZu(id);
  }
  return id;
}

/** E261: zuletzt geschlossene Tabs (nur in dieser Sitzung) – „Tab wieder öffnen“ */
const geschlossen: string[] = [];
export function tabWiederOeffnen() {
  const url = geschlossen.pop();
  if (url) neuerTab(url);
}

export function tabSchliessen(id: string) {
  const weg = zustand.tabs.find((t) => t.id === id);
  if (weg && zustand.tabs.length > 1) geschlossen.push(weg.url);
  if (geschlossen.length > 20) geschlossen.shift();
  if (zustand.tabs.length <= 1) {
    // der letzte Tab bleibt – zurück auf das Dorf
    const t = zustand.tabs[0]!;
    setzen({ ...zustand, tabs: [{ ...t, url: '/' }] });
    history.pushState(null, '', '/');
    window.dispatchEvent(new PopStateEvent('popstate'));
    return;
  }
  const i = zustand.tabs.findIndex((t) => t.id === id);
  const tabs = zustand.tabs.filter((t) => t.id !== id);
  const zuletzt = zustand.zuletzt.filter((x) => x !== id);
  if (id !== zustand.aktiv) {
    setzen({ ...zustand, tabs, zuletzt });
    return;
  }
  const naechster = zuletzt.find((x) => tabs.some((t) => t.id === x)) ?? tabs[Math.max(0, i - 1)]!.id;
  setzen({ ...zustand, tabs, zuletzt });
  wechselnZu(naechster, true);
}

export function tabVerschieben(id: string, nachIndex: number) {
  const tabs = zustand.tabs.filter((t) => t.id !== id);
  const t = zustand.tabs.find((x) => x.id === id);
  if (!t) return;
  tabs.splice(Math.max(0, Math.min(tabs.length, nachIndex)), 0, t);
  setzen({ ...zustand, tabs });
}

/** nächster/vorheriger Tab (Strg+Tab / Strg+Shift+Tab) */
export function tabWeiter(richtung: 1 | -1) {
  const i = zustand.tabs.findIndex((t) => t.id === zustand.aktiv);
  const n = zustand.tabs.length;
  tabAktivieren(zustand.tabs[(i + richtung + n) % n]!.id);
}
/** Tab Nummer n (1-basiert; 9 = letzter) */
export function tabNummer(n: number) {
  const t = n >= 9 ? zustand.tabs.at(-1) : zustand.tabs[n - 1];
  if (t) tabAktivieren(t.id);
}

/** welche Tabs gerade gemountet sind: der aktive + die zuletzt benutzten haltbaren */
export function gemountet(z: Zustand): Set<string> {
  const s = new Set<string>([z.aktiv]);
  for (const id of z.zuletzt) {
    if (s.size >= GEMOUNTET) break;
    const t = z.tabs.find((x) => x.id === id);
    if (t && haltbar(t.url)) s.add(id);
  }
  return s;
}

/** Kontext: in welchem Tab eine Seite steckt (useOrt liest dann dessen Adresse) */
export const TabKontext = createContext<string | null>(null);
export function useTabId() {
  return useContext(TabKontext);
}
/** ist die Seite im aktiven Tab? (versteckte Seiten sollen keine globalen Tasten fangen) */
export function useTabAktiv() {
  const id = useTabId();
  const z = useTabs();
  return id == null || z.aktiv === id;
}
