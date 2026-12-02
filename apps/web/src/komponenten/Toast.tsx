// E258: kurze Meldungen unten in der Mitte (Ereignis „dorf:meldung“ mit Text) – z. B. „liegt in der Ablage“
import { useEffect, useState } from 'react';

export function Toast() {
  const [l, setL] = useState<{ id: number; text: string }[]>([]);
  useEffect(() => {
    let n = 0;
    const auf = (e: Event) => {
      const text = String((e as CustomEvent).detail ?? '');
      if (!text) return;
      const id = ++n;
      setL((x) => [...x.slice(-2), { id, text }]);
      window.setTimeout(() => setL((x) => x.filter((y) => y.id !== id)), 2800);
    };
    window.addEventListener('dorf:meldung', auf);
    return () => window.removeEventListener('dorf:meldung', auf);
  }, []);
  if (!l.length) return null;
  return (
    <div className="toast-stapel" role="status" aria-live="polite">
      {l.map((t) => (
        <div key={t.id} className="toast">
          {t.text}
        </div>
      ))}
    </div>
  );
}
