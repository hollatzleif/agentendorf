// E293: Knopf in der Kopfleiste (Dorf und Apple) – schaltet die App für den Corsair Xeneon Edge um (32:9 quer, 9:32 hochkant).
// Nur dieses Gerät. „Automatisch“ schaltet je nach Fensterform: sehr breit → quer, sehr hoch → hochkant, sonst normal.
import { useEffect, useRef, useState } from 'react';
import { edgeSetzen, useEdge, useEdgeWahl, type EdgeWahl } from '../edge';
import { Symbol } from '../apple/Ikon';

const WAHLEN: { wert: EdgeWahl; text: string; hilfe: string }[] = [
  { wert: 'aus', text: 'Normal', hilfe: 'wie bisher' },
  { wert: 'quer', text: 'Edge quer', hilfe: '2560 × 720 – Leiste liegt' },
  { wert: 'hochkant', text: 'Edge hochkant', hilfe: '720 × 2560 – Leiste steht' },
  { wert: 'auto', text: 'Automatisch', hilfe: 'nach Fensterform' },
];

export function EdgeKnopf({ variante }: { variante: 'dorf' | 'apple' }) {
  const wahl = useEdgeWahl();
  const lage = useEdge();
  const [offen, setOffen] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!offen) return;
    const weg = (e: PointerEvent) => box.current && !box.current.contains(e.target as Node) && setOffen(false);
    const taste = (e: KeyboardEvent) => e.key === 'Escape' && setOffen(false);
    document.addEventListener('pointerdown', weg);
    document.addEventListener('keydown', taste);
    return () => {
      document.removeEventListener('pointerdown', weg);
      document.removeEventListener('keydown', taste);
    };
  }, [offen]);
  const titel = lage ? `Xeneon Edge: ${lage === 'quer' ? 'quer' : 'hochkant'}${wahl === 'auto' ? ' (automatisch)' : ''}` : 'Xeneon-Edge-Modus';
  return (
    <div className={`edge-wahl edge-wahl-${variante}`} ref={box}>
      <button
        type="button"
        className={variante === 'apple' ? `a-glasknopf${lage ? ' edge-an' : ''}` : `edge-knopf${lage ? ' aktiv' : ''}`}
        aria-haspopup="menu"
        aria-expanded={offen}
        aria-label="Xeneon-Edge-Modus"
        title={titel}
        data-testid="edge-knopf"
        onClick={() => setOffen((o) => !o)}
      >
        {variante === 'apple' ? <Symbol name={lage === 'hochkant' ? 'edge_hochkant' : 'edge_quer'} /> : <LeisteSymbol hochkant={lage === 'hochkant'} />}
      </button>
      {offen && (
        <div className="edge-menue" role="menu" aria-label="Xeneon-Edge-Modus" data-testid="edge-menue">
          <p className="edge-menue-titel">Xeneon Edge · dieses Gerät</p>
          {WAHLEN.map((w) => (
            <button
              key={w.wert}
              type="button"
              role="menuitemradio"
              aria-checked={wahl === w.wert}
              className={wahl === w.wert ? 'gewaehlt' : ''}
              onClick={() => {
                edgeSetzen(w.wert);
                setOffen(false);
              }}
            >
              <span className="edge-menue-haken" aria-hidden>
                {wahl === w.wert ? '✓' : ''}
              </span>
              <span>
                <strong>{w.text}</strong>
                <small>{w.hilfe}</small>
              </span>
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

/** Dorf-Design: eigenes kleines Bild (die Symbole der Apple-Oberfläche gibt es im Dorf-Design nicht) */
function LeisteSymbol({ hochkant }: { hochkant: boolean }) {
  return (
    <svg className="edge-bild" viewBox="0 0 24 24" width="1.25em" height="1.25em" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" aria-hidden>
      {hochkant ? <rect x="8.2" y="1.5" width="7.6" height="21" rx="1.6" /> : <rect x="1.5" y="8" width="21" height="7.5" rx="1.6" />}
    </svg>
  );
}
