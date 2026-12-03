import { useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { WOCHENREVIEW_SCHRITTE, type WochenreviewSchritt, type WochenreviewStand } from '@dorf/shared';
import { api } from '../api';
import { linkKlick, navigieren } from '../router';
import { WochenrueckblickAnsicht } from '../komponenten/WochenrueckblickAnsicht';
import { WochenzieleKarte } from '../komponenten/WochenzieleKarte';
import { WochenPlan } from '../komponenten/WochenPlan';
import { GewohnheitenKarte } from '../komponenten/GewohnheitenKarte';
import { Projekte } from '../komponenten/Projekte';
import { UeberfaelligAufraeumen } from '../komponenten/UeberfaelligAufraeumen';
import { E } from '../apple/tag';

/**
 * E129: Wochenplanung (/planen) – das 10-Minuten-Ritual am Sonntag (oder Montag früh) auf einer Seite.
 * E267: dazu „Überfälliges aufräumen“, der Stand liegt auf dem Server (gleich auf allen Geräten, „Wartet auf dich“
 * erinnert So/Mo), und /wochenreview führt Schritt für Schritt durch dieselben Bausteine bis „Fertig“.
 */
const SCHRITTE: readonly (readonly [WochenreviewSchritt, string, string])[] = [
  ['rueckblick', '1 · Zurückschauen', 'Was lief gut, was blieb liegen? Ein Blick genügt.'],
  ['ziele', '2 · Drei Ziele', 'Welche 3 Dinge sollen diese Woche fertig werden? Weniger ist mehr.'],
  ['aufraeumen', '3 · Überfälliges aufräumen', 'Was liegen geblieben ist: erledigen, neu einplanen, ohne Datum parken oder wegwerfen.'],
  ['verteilen', '4 · Woche verteilen', 'To-dos aus dem Eingang auf die Tage – „✨ Woche verteilen“ macht einen Vorschlag.'],
  ['gewohnheiten', '5 · Gewohnheiten', 'Passt der Rhythmus noch? Ein Häkchen weniger ist besser als ein Vorsatz zu viel.'],
];
if (SCHRITTE.length !== WOCHENREVIEW_SCHRITTE.length) throw new Error('Wochenreview-Schritte passen nicht zusammen');

export function WochePlanen({ gefuehrt = false }: { gefuehrt?: boolean }) {
  const qc = useQueryClient();
  const stand = useQuery({ queryKey: ['wochenreview'], queryFn: () => api<WochenreviewStand>('/api/wochenreview') });
  const fertig = stand.data?.schritte ?? [];
  // abschliessen: true = fertig, false = wieder offen, undefined = Stand „fertig“ unverändert
  const speichern = async (schritte: WochenreviewSchritt[], abschliessen?: boolean) => {
    if (stand.data) {
      const { fertig: f, ...rest } = stand.data;
      qc.setQueryData(['wochenreview'], { ...rest, schritte, ...(abschliessen === true ? { fertig: f ?? Date.now() } : abschliessen === false || !f ? {} : { fertig: f }) });
    }
    await api('/api/wochenreview', { methode: 'PUT', body: { schritte, ...(abschliessen !== undefined ? { fertig: abschliessen } : {}) } }).catch(() => undefined);
    void qc.invalidateQueries({ queryKey: ['wochenreview'] });
    void qc.invalidateQueries({ queryKey: ['wartet'] });
  };
  // alle Häkchen gesetzt = Review fertig (auch ohne den geführten Ablauf)
  const haken = (k: WochenreviewSchritt, an: boolean) => {
    const neu = an ? [...new Set([...fertig, k])] : fertig.filter((x) => x !== k);
    void speichern(neu, neu.length === SCHRITTE.length);
  };
  const sonntag = new Date().toLocaleDateString('en-GB', { timeZone: 'Europe/Vienna', weekday: 'short' }) === 'Sun';
  return (
    <section className="planen" aria-label="Wochenplanung">
      <a href="/heute" onClick={linkKlick}>
        ← Heute
      </a>
      <h1>
        <E e="🗓️" /> {gefuehrt ? 'Wochenreview' : 'Woche planen'}
      </h1>
      <p className="leise">
        10 Minuten, fünf Schritte – {sonntag ? 'heute für die kommende Woche' : 'für diese Woche'}.{' '}
        <strong>
          {fertig.length}/{SCHRITTE.length} erledigt
        </strong>
        {fertig.length === SCHRITTE.length && ' – gute Woche! 🌸'}{' '}
        {gefuehrt ? (
          <a href="/planen" onClick={linkKlick}>
            Alles auf einer Seite
          </a>
        ) : (
          <a href="/wochenreview" onClick={linkKlick}>
            Schritt für Schritt →
          </a>
        )}
      </p>
      {!gefuehrt && (
      <nav className="planen-schritte" aria-label="Schritte">
        {SCHRITTE.map(([k, titel]) => (
          <a key={k} href={`#${k}`} className={fertig.includes(k) ? 'fertig' : ''}>
            {fertig.includes(k) ? '✓ ' : ''}
            {titel}
          </a>
        ))}
      </nav>
      )}
      {gefuehrt ? (
        <Gefuehrt fertig={fertig} montag={stand.data?.woche ?? ''} sonntag={sonntag} abgeschlossen={!!stand.data?.fertig} speichern={speichern} />
      ) : (
        SCHRITTE.map(([k, titel, text]) => (
        <section key={k} id={k} className={`planen-schritt${fertig.includes(k) ? ' fertig' : ''}`} aria-label={titel}>
          <div className="planen-kopf">
            <h2>{titel}</h2>
            <label className="planen-haken">
              <input type="checkbox" checked={fertig.includes(k)} onChange={(e) => haken(k, e.target.checked)} aria-label={`${titel} erledigt`} /> erledigt
            </label>
          </div>
          <p className="leise">{text}</p>
          <SchrittInhalt k={k} montag={stand.data?.woche ?? ''} sonntag={sonntag} />
        </section>
        ))
      )}
    </section>
  );
}

function SchrittInhalt({ k, montag, sonntag }: { k: WochenreviewSchritt; montag: string; sonntag: boolean }) {
  return (
    <>
      {k === 'rueckblick' && <WochenrueckblickAnsicht />}
      {k === 'ziele' && <WochenzieleKarte />}
      {k === 'ziele' && (
        // E165: Ziele entstehen oft aus Projekten – was ruht, fällt hier auf
        <details className="planen-projekte">
          <summary>
            <E e="📁" /> Deine Projekte ansehen
          </summary>
          <Projekte />
        </details>
      )}
      {k === 'aufraeumen' && montag && <UeberfaelligAufraeumen montag={montag} />}
      {k === 'verteilen' && <WochenPlan startVersatz={sonntag ? 1 : 0} />}
      {k === 'gewohnheiten' && <GewohnheitenKarte />}
    </>
  );
}

/** E267: /wochenreview – ein Schritt nach dem anderen; „Weiter“ hakt ab, am Ende „Fertig“ */
function Gefuehrt({
  fertig,
  montag,
  sonntag,
  abgeschlossen,
  speichern,
}: {
  fertig: WochenreviewSchritt[];
  montag: string;
  sonntag: boolean;
  abgeschlossen: boolean;
  speichern: (s: WochenreviewSchritt[], abschliessen?: boolean) => Promise<void>;
}) {
  const ersterOffener = SCHRITTE.findIndex(([k]) => !fertig.includes(k));
  const [nr, setNr] = useState<number | null>(null);
  const i = nr ?? (ersterOffener < 0 ? SCHRITTE.length - 1 : ersterOffener);
  const [k, titel, text] = SCHRITTE[i]!;
  if (abgeschlossen && nr === null)
    return (
      <div className="karte planen-fertig" data-testid="wochenreview-fertig">
        <h2>✓ Wochenreview erledigt</h2>
        <p>Gute Woche! 🌸 Du kannst jeden Schritt trotzdem noch einmal ansehen.</p>
        <button type="button" onClick={() => setNr(0)}>
          Noch einmal durchgehen
        </button>{' '}
        <a href="/heute" onClick={linkKlick}>
          Zu „Mein Tag“
        </a>
      </div>
    );
  const letzter = i === SCHRITTE.length - 1;
  return (
    <section className="planen-schritt" aria-label={titel} data-testid="wochenreview-schritt">
      <div className="planen-kopf">
        <h2>{titel}</h2>
        <span className="leise">
          Schritt {i + 1} von {SCHRITTE.length}
        </span>
      </div>
      <p className="leise">{text}</p>
      <SchrittInhalt k={k} montag={montag} sonntag={sonntag} />
      <div className="planen-weiter">
        <button type="button" disabled={i === 0} onClick={() => setNr(i - 1)}>
          ← Zurück
        </button>
        {letzter ? (
          <button
            type="button"
            className="haupt"
            onClick={() =>
              void speichern([...new Set([...fertig, k])], true).then(() => {
                setNr(null);
                navigieren('/wochenreview', true);
              })
            }
          >
            ✓ Fertig
          </button>
        ) : (
          <button type="button" className="haupt" onClick={() => void speichern([...new Set([...fertig, k])]).then(() => setNr(i + 1))}>
            Weiter →
          </button>
        )}
      </div>
    </section>
  );
}
