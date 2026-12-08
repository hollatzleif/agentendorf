import { useEffect, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { SCHACH_STANDARD, type FehlerMotiv, type SchachEinstellungen } from '@dorf/shared/schach';
import { api } from '../api';
import { navigieren, useOrt } from '../router';
import { engineBeenden } from './engine';
import { EndspielAnsicht, FehlerAnsicht, PartienAnsicht, RepertoireAnsicht } from './Lernen';
import { RaetselAnsicht } from './Raetsel';
import { SpielAnsicht, type SpielStart } from './Spiel';
import './schach.css';

/** E279–E281 – Schachhaus: /schach (nur hier werden Brett, chess.js und Stockfish geladen) */
const ANSICHTEN = [
  ['spielen', '♟ Spielen'],
  ['raetsel', '🧩 Rätsel'],
  ['fehler', '📉 Meine Fehler'],
  ['repertoire', '📖 Repertoire'],
  ['endspiele', '♔ Endspiele'],
  ['partien', '🗂 Partien'],
] as const;
type Ansicht = (typeof ANSICHTEN)[number][0];

export function SchachSeite() {
  const { suche } = useOrt();
  const ansicht = (ANSICHTEN.find(([a]) => a === suche.get('ansicht'))?.[0] ?? 'spielen') as Ansicht;
  const einst = useQuery({ queryKey: ['schach', 'einstellungen'], queryFn: () => api<SchachEinstellungen>('/api/schach/einstellungen') });
  const faehig = useQuery({ queryKey: ['schach', 'faehigkeiten'], queryFn: () => api<{ engine: boolean; maia: boolean }>('/api/schach/faehigkeiten'), staleTime: 300_000 });
  const [start, setStart] = useState<SpielStart | null>(null);
  const [motiv, setMotiv] = useState<FehlerMotiv | null>(null);
  useEffect(() => () => engineBeenden(), []);
  const wechseln = (a: Ansicht) => navigieren(`/schach${a === 'spielen' ? '' : `?ansicht=${a}`}`, true);

  return (
    <div className="schach-seite-ganz" data-bereich="schach">
      <nav className="reiter schach-reiter" aria-label="Schachhaus">
        {ANSICHTEN.map(([a, t]) => (
          <button key={a} type="button" className={a === ansicht ? 'aktiv' : ''} onClick={() => wechseln(a)} data-testid={`schach-ansicht-${a}`}>
            {t}
          </button>
        ))}
      </nav>
      {ansicht === 'spielen' && <SpielAnsicht einstellungen={einst.data ?? SCHACH_STANDARD} maiaDa={!!faehig.data?.maia} start={start} onGestartet={() => setStart(null)} />}
      {ansicht === 'raetsel' && <RaetselAnsicht motivVorgabe={motiv} />}
      {ansicht === 'fehler' && (
        <FehlerAnsicht
          onUeben={(m) => {
            setMotiv(m);
            wechseln('raetsel');
          }}
        />
      )}
      {ansicht === 'repertoire' && <RepertoireAnsicht />}
      {ansicht === 'endspiele' && (
        <EndspielAnsicht
          onStart={(s) => {
            setStart({ ...s });
            wechseln('spielen');
          }}
        />
      )}
      {ansicht === 'partien' && <PartienAnsicht />}
    </div>
  );
}
