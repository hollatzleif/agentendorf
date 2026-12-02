import { useSyncExternalStore } from 'react';
import { adresseGeaendert, neuerTab, useTabId, useTabs } from './tabs/tabs';

/** Minimaler Router über die History-API. E257: die Adresse gehört dem aktiven Tab (tabs/tabs.ts). */
const zuhoerer = new Set<() => void>();
window.addEventListener('popstate', () => {
  adresseGeaendert();
  zuhoerer.forEach((f) => f());
});

export function navigieren(url: string, ersetzen = false) {
  if (url === location.pathname + location.search) return;
  if (ersetzen) history.replaceState(null, '', url);
  else history.pushState(null, '', url);
  adresseGeaendert();
  zuhoerer.forEach((f) => f());
  window.scrollTo(0, 0);
}

export function useOrt() {
  const href = useSyncExternalStore(
    (f) => {
      zuhoerer.add(f);
      return () => zuhoerer.delete(f);
    },
    () => location.pathname + location.search,
  );
  // E257: Seiten in versteckten Tabs sehen IHRE Adresse, nicht die des aktiven Tabs
  const tabId = useTabId();
  const tabs = useTabs();
  const eigener = tabId && tabId !== tabs.aktiv ? tabs.tabs.find((t) => t.id === tabId)?.url : null;
  const url = new URL(eigener ?? href, location.origin);
  return { pfad: url.pathname, suche: url.searchParams };
}

/** E259: Dokument im Reader (Vollbild, Markieren, Bibliothekar) */
export const lesenUrl = (pfad: string, seite?: number) => `/lesen?pfad=${encodeURIComponent(pfad)}${seite ? `&seite=${seite}` : ''}`;

export const bibliothekUrl = (pfad: string, q?: string) =>
  `/bibliothek?pfad=${encodeURIComponent(pfad)}${q ? `&q=${encodeURIComponent(q)}` : ''}`;

/** Für <a>-Elemente: Klick ohne Neuladen. */
export function linkKlick(e: React.MouseEvent<HTMLAnchorElement>) {
  if (e.shiftKey || e.altKey || e.button !== 0) return;
  const href = e.currentTarget.getAttribute('href');
  if (!href || !href.startsWith('/') || href.startsWith('/api/')) return;
  e.preventDefault();
  // E257: Strg/⌘+Klick = neuer Tab im Dorf (im Hintergrund), Shift+Klick bleibt das Browser-Fenster
  if (e.metaKey || e.ctrlKey) {
    neuerTab(href, true);
    return;
  }
  navigieren(href);
}

/** E257: Mittelklick auf einen internen Link → neuer Tab im Dorf (statt Browser-Tab) */
export function mittelklickAbfangen() {
  const auf = (e: MouseEvent) => {
    if (e.button !== 1) return;
    const a = (e.target as Element | null)?.closest?.('a[href]');
    const href = a?.getAttribute('href');
    if (!href || !href.startsWith('/') || href.startsWith('/api/') || a?.getAttribute('target') === '_blank' || a?.hasAttribute('download')) return;
    e.preventDefault();
    neuerTab(href, true);
  };
  // mousedown verhindert das Scroll-Symbol, auxclick öffnet
  const runter = (e: MouseEvent) => {
    if (e.button === 1 && (e.target as Element | null)?.closest?.('a[href^="/"]')) e.preventDefault();
  };
  document.addEventListener('auxclick', auf);
  document.addEventListener('mousedown', runter);
  return () => {
    document.removeEventListener('auxclick', auf);
    document.removeEventListener('mousedown', runter);
  };
}

