// E267: Nutzung zählen – wie oft Leif Gebäude, Reiter und Seiten öffnet. Gebündelt im Speicher, minütlich und beim
// Verlassen/Verstecken der Seite an den Server (POST /api/nutzung). Nur Zähler, keine Inhalte; Fehler sind egal.
import { useMemo } from 'react';
import { useQuery } from '@tanstack/react-query';
import type { Ausgeblendet } from '@dorf/shared';
import { api } from './api';

let puffer: Record<string, number> = {};
let gestartet = false;

function senden(beimVerlassen = false): Promise<unknown> {
  const zaehler = puffer;
  if (!Object.keys(zaehler).length) return Promise.resolve();
  puffer = {};
  return fetch('/api/nutzung', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    credentials: 'same-origin',
    body: JSON.stringify({ zaehler }),
    keepalive: beimVerlassen,
  }).catch(() => undefined);
}

export function nutzungZaehlen(schluessel: string) {
  if (schluessel.length > 205) return;
  if (!gestartet) {
    gestartet = true;
    setInterval(() => void senden(), 60_000);
    document.addEventListener('visibilitychange', () => document.visibilityState === 'hidden' && void senden(true));
    window.addEventListener('pagehide', () => void senden(true));
  }
  if (Object.keys(puffer).length >= 100 && !(schluessel in puffer)) void senden();
  puffer[schluessel] = Math.min(1000, (puffer[schluessel] ?? 0) + 1);
}

/** sofort senden (vor dem Anzeigen der Zahlen) */
export function nutzungSenden(): Promise<unknown> {
  return senden();
}

/** Seitenschlüssel ohne Kennungen (Chat-ID, Bot-ID …), Gebäude zählt GebaeudeInhalt selbst (mit Reiter) */
export function seitenSchluessel(pfad: string): string | null {
  if (pfad.startsWith('/gebaeude/') || pfad === '/') return null;
  const teile = pfad.split('/').filter(Boolean);
  if (teile[0] === 'chats' || teile[0] === 'hafen') return `seite:/${teile[0]}`;
  return `seite:/${teile.slice(0, 2).join('/')}`;
}

export function useAusgeblendet() {
  const q = useQuery({ queryKey: ['ausgeblendet'], queryFn: () => api<Ausgeblendet>('/api/ausgeblendet'), staleTime: 5 * 60_000 });
  return useMemo(() => {
    const g = new Set(q.data?.gebaeude ?? []);
    const r = new Set(q.data?.reiter ?? []);
    return { daten: q.data, gebaeudeAus: (id: string) => g.has(id), reiterAus: (id: string, reiter: string) => r.has(`${id}/${reiter}`) };
  }, [q.data]);
}
