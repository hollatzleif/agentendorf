// E296: Knopf in der Kopfleiste (Dorf und Apple, nur am PC) – öffnet das Edge-Fenster für den Corsair Xeneon Edge,
// in dem Edgar wohnt (ersetzt den Edge-Modus aus E293). Läuft über das Befehlsregister (Befehl edge.fenster).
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
      className={variante === 'apple' ? 'a-glasknopf' : 'dunkel-schalter edge-knopf'}
      title="Edge-Fenster öffnen – Edgar auf dem Xeneon Edge"
      aria-label="Edge-Fenster öffnen"
      data-testid="edge-knopf"
      onClick={() => ausfuehren('edge.fenster')}
    >
      {variante === 'apple' ? (
        <Symbol name="edge_quer" />
      ) : (
        <svg viewBox="0 0 24 24" width="1.15em" height="1.15em" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" aria-hidden style={{ verticalAlign: '-0.15em' }}>
          <rect x="1.5" y="8" width="21" height="7.5" rx="1.6" />
        </svg>
      )}
    </button>
  );
}
