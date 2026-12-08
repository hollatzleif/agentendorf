import { useQuery } from '@tanstack/react-query';
import type { SchachFehlerStatistik, SchachPartieInfo, SchachRaetselStand, SchachRepertoire } from '@dorf/shared/schach';
import { MOTIV_TEXT } from '@dorf/shared/schach';
import { api } from '../api';
import { linkKlick } from '../router';
import { Em } from '../apple/wissen-teile';

/** E279–E281 – Schachhaus im Gebäude-Fenster: „Heute dran“ (Trainingsplan ohne KI), Stand, letzte Partien. Brett/Engine erst auf /schach. */
const ERGEBNIS: Record<string, string> = { '1-0': 'Weiß gewinnt', '0-1': 'Schwarz gewinnt', '1/2-1/2': 'Remis', '*': 'offen' };

function ergebnisFuerLeif(p: SchachPartieInfo): string {
  if (p.ergebnis === '1/2-1/2') return '½';
  if (p.ergebnis === '*') return '–';
  return (p.ergebnis === '1-0') === (p.farbe === 'w') ? '✓ gewonnen' : '✗ verloren';
}

export function SchachUebersicht() {
  const stand = useQuery({ queryKey: ['schach', 'raetsel', 'stand'], queryFn: () => api<SchachRaetselStand>('/api/schach/raetsel/stand') });
  const fehler = useQuery({ queryKey: ['schach', 'fehler'], queryFn: () => api<SchachFehlerStatistik>('/api/schach/fehler') });
  const partien = useQuery({ queryKey: ['schach', 'partien', 5], queryFn: () => api<SchachPartieInfo[]>('/api/schach/partien?anzahl=5') });
  const rep = useQuery({ queryKey: ['schach', 'repertoire'], queryFn: () => api<SchachRepertoire>('/api/schach/repertoire') });
  const s = stand.data;
  const plan: { text: string; href: string }[] = [];
  if (s && s.faelligEigene > 0) plan.push({ text: `${s.faelligEigene} eigene Fehler als Rätsel wiederholen`, href: '/schach?ansicht=raetsel' });
  const schwach = fehler.data?.schwaechen ?? [];
  if (schwach.length) plan.push({ text: `10 Rätsel zu „${MOTIV_TEXT[schwach[0]!]}“ – dein häufigster Fehler`, href: '/schach?ansicht=fehler' });
  if (rep.data && rep.data.faellig > 0) plan.push({ text: `${rep.data.faellig} Eröffnungsstellungen wiederholen`, href: '/schach?ansicht=repertoire' });
  if (s && s.lichess === 0) plan.push({ text: 'Lichess-Rätsel einmal laden (Rätsel → „Laden“, dauert ein paar Minuten)', href: '/schach?ansicht=raetsel' });
  else if (s && !schwach.length) plan.push({ text: '10 Rätsel in deiner Stärke', href: '/schach?ansicht=raetsel' });
  plan.push({ text: 'Eine Partie im Lernmodus spielen', href: '/schach' });
  if (plan.length < 4) plan.push({ text: 'Ein Endspiel üben', href: '/schach?ansicht=endspiele' });

  return (
    <div className="schach-uebersicht" data-testid="schach-uebersicht">
      <p>
        <a className="knopf haupt" href="/schach" onClick={linkKlick} data-testid="schach-oeffnen">
          <Em e="♟" /> Spielen
        </a>{' '}
        <a className="knopf" href="/schach?ansicht=raetsel" onClick={linkKlick}>
          <Em e="🧩" /> Rätsel
        </a>{' '}
        <a className="knopf" href="/schach?ansicht=fehler" onClick={linkKlick}>
          <Em e="📉" /> Meine Fehler
        </a>
      </p>
      <h2>Heute dran</h2>
      <ol data-testid="schach-heute">
        {plan.slice(0, 4).map((p) => (
          <li key={p.text}>
            <a href={p.href} onClick={linkKlick}>
              {p.text}
            </a>
          </li>
        ))}
      </ol>
      {s && (
        <p className="leise" data-testid="schach-stand">
          Rätsel-Elo {Math.round(s.elo)} · heute {s.heute.geloest}/{s.heute.versuche} gelöst · {s.eigene} eigene und {s.lichess.toLocaleString('de-AT')} Lichess-Rätsel
        </p>
      )}
      <h2>Letzte Partien</h2>
      {partien.data?.length ? (
        <ul>
          {partien.data.map((p) => (
            <li key={p.id}>
              <a href={`/schach?ansicht=partien&partie=${encodeURIComponent(p.id)}`} onClick={linkKlick}>
                {new Date(p.erstellt).toLocaleDateString('de-AT')} gegen {p.gegner}
              </a>{' '}
              – {ergebnisFuerLeif(p)}
              <span className="leise"> ({ERGEBNIS[p.ergebnis]}, {p.zuege} Züge{p.genauigkeit !== null ? `, Genauigkeit ${Math.round(p.genauigkeit)} %` : ''})</span>
            </li>
          ))}
        </ul>
      ) : (
        <p className="leise">Noch keine Partie – jede beendete Partie landet als PGN in <code>Schachhaus/partien/</code>.</p>
      )}
    </div>
  );
}
