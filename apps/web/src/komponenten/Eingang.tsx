// E266: Eingabefenster „Eingang“ – überall über Taste E, den ➕-Knopf in der Kopfleiste oder die Palette (Ereignis dorf:eingang).
import { useEffect, useState } from 'react';
import { EingangFeld } from './EingangFeld';

export function Eingang() {
  const [offen, setOffen] = useState(false);
  useEffect(() => {
    const auf = () => setOffen(true);
    window.addEventListener('dorf:eingang', auf);
    return () => window.removeEventListener('dorf:eingang', auf);
  }, []);
  useEffect(() => {
    if (!offen) return;
    const esc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOffen(false);
    };
    window.addEventListener('keydown', esc);
    return () => window.removeEventListener('keydown', esc);
  }, [offen]);
  if (!offen) return null;
  return (
    <div className="fenster-hintergrund palette-hintergrund" onClick={() => setOffen(false)}>
      <div className="palette karte eingang" role="dialog" aria-label="Eingang" onClick={(e) => e.stopPropagation()} data-testid="eingang">
        <EingangFeld
          fertig={(art) => {
            window.dispatchEvent(new CustomEvent('dorf:meldung', { detail: art === 'auftrag' ? '🎩 Der Bürgermeister legt los' : 'Erledigt ✓' }));
            setTimeout(() => setOffen(false), 400);
          }}
        />
      </div>
    </div>
  );
}
