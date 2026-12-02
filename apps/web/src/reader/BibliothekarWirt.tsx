// E260: hört überall auf „Bibliothekar fragen“ und lädt das Fenster erst dann (Chat-Teil ist schwer)
import { lazy, Suspense, useEffect, useState } from 'react';
import type { BibliothekarAnfrage } from './AuswahlLeiste';

const Fenster = lazy(() => import('./Bibliothekar'));

export function BibliothekarWirt() {
  const [a, setA] = useState<BibliothekarAnfrage | null>(null);
  useEffect(() => {
    const f = (e: Event) => setA({ ...(e as CustomEvent<BibliothekarAnfrage>).detail });
    window.addEventListener('dorf:bibliothekar', f);
    return () => window.removeEventListener('dorf:bibliothekar', f);
  }, []);
  if (!a) return null;
  return (
    <Suspense fallback={null}>
      <Fenster anfrage={a} schliessen={() => setA(null)} />
    </Suspense>
  );
}
