// E296: Knopf in der Kopfleiste (Dorf und Apple, nur am PC) – öffnet das Edge-Fenster für den Corsair Xeneon Edge,
// in dem Edgar wohnt (ersetzt den Edge-Modus aus E293). Läuft über das Befehlsregister (Befehl edge.fenster).
// E308: mit Aufschrift „Edgar“ – das Symbol allein fand Leif nicht.
import { useState } from 'react';
import { Symbol } from '../apple/Ikon';
import { amPc } from '../edge/fenster';
import { ausfuehren } from '../befehle/befehle';

export function EdgeKnopf({ variante }: { variante: 'dorf' | 'apple' }) {
  const [pc] = useState(amPc);
  if (!pc) return null;
  return (
    <button
      type="button"
      className={variante === 'apple' ? 'a-glasknopf edge-knopf-apple' : 'dunkel-schalter edge-knopf'}
      title="Edgar öffnen – dein Assistent auf dem Xeneon Edge"
      aria-label="Edgar öffnen"
      data-testid="edge-knopf"
      onClick={() => ausfuehren('edge.fenster')}
    >
      {variante === 'apple' ? (
        <>
          <Symbol name="edge_quer" />
          <span className="edge-knopf-text">Edgar</span>
        </>
      ) : (
        <>
          <svg viewBox="0 0 24 24" width="1.15em" height="1.15em" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" aria-hidden style={{ verticalAlign: '-0.15em' }}>
            <rect x="1.5" y="8" width="21" height="7.5" rx="1.6" />
          </svg>
          <span className="edge-knopf-text">Edgar</span>
        </>
      )}
    </button>
  );
}
