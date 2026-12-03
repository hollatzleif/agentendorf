// E267: Aufräumen – wie oft Leif Gebäude, Reiter und Seiten in den letzten 30/90 Tagen geöffnet hat; Selten-Genutztes
// lässt sich ausblenden (Seitenleiste, Dorfplatz-Liste, Palette, Reiter). Nichts wird gelöscht; das 3D-Dorf und die Agenten
// sehen weiter alles. Was gerade offen ist, bleibt immer sichtbar.
import { useEffect, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import type { Ausgeblendet, Gebaeude, NutzungAntwort } from '@dorf/shared';
import { api, ApiFehler } from '../api';
import { reiterFuer } from '../seiten/Gebaeude';
import { nutzungSenden } from '../nutzung';

const datum = (t: string) => new Date(`${t}T12:00:00Z`).toLocaleDateString('de-AT', { day: 'numeric', month: 'numeric', year: '2-digit', timeZone: 'UTC' });

export function AufraeumenEinstellungen() {
  const qc = useQueryClient();
  const gebaeude = useQuery({ queryKey: ['gebaeude'], queryFn: () => api<Gebaeude[]>('/api/gebaeude') });
  const n30 = useQuery({
    queryKey: ['nutzung', 30],
    queryFn: async () => {
      await nutzungSenden();
      return api<NutzungAntwort>('/api/nutzung?tage=30');
    },
  });
  const n90 = useQuery({
    queryKey: ['nutzung', 90],
    queryFn: async () => {
      await nutzungSenden();
      return api<NutzungAntwort>('/api/nutzung?tage=90');
    },
  });
  const aus = useQuery({ queryKey: ['ausgeblendet'], queryFn: () => api<Ausgeblendet>('/api/ausgeblendet') });
  const [offen, setOffen] = useState<string | null>(null);
  const [fehler, setFehler] = useState('');

  const zahl = (d: NutzungAntwort | undefined, k: string) => d?.eintraege.find((e) => e.schluessel === k)?.anzahl ?? 0;
  const zuletzt = (k: string) => n90.data?.eintraege.find((e) => e.schluessel === k)?.zuletzt;
  // lokal sofort umschalten (die Query meldet sich erst im nächsten Takt – ein gesteuertes Häkchen spränge sonst zurück)
  const [stand, setStand] = useState<Ausgeblendet>({ gebaeude: [], reiter: [] });
  useEffect(() => {
    if (aus.data) setStand(aus.data);
  }, [aus.data]);

  const speichern = async (neu: Ausgeblendet) => {
    setFehler('');
    setStand(neu);
    qc.setQueryData(['ausgeblendet'], neu);
    try {
      await api('/api/ausgeblendet', { methode: 'PUT', body: neu });
    } catch (e) {
      setFehler(e instanceof ApiFehler ? e.message : String(e));
    }
    void qc.invalidateQueries({ queryKey: ['ausgeblendet'] });
  };
  const umschalten = (liste: 'gebaeude' | 'reiter', wert: string, an: boolean) =>
    speichern({ ...stand, [liste]: an ? [...stand[liste].filter((x) => x !== wert), wert] : stand[liste].filter((x) => x !== wert) });

  const liste = [...(gebaeude.data ?? [])].sort((a, b) => zahl(n90.data, `gebaeude:${b.id}`) - zahl(n90.data, `gebaeude:${a.id}`));
  const seiten = (n90.data?.eintraege ?? []).filter((e) => e.schluessel.startsWith('seite:'));

  return (
    <div className="karte" data-testid="aufraeumen-einstellungen">
      <h2>🧹 Aufräumen</h2>
      <p className="leise">
        Wie oft du was öffnest. Selten Genutztes kannst du ausblenden – es verschwindet aus Seitenleiste, Gebäude-Liste, Palette und Reitern, wird aber
        nicht gelöscht. Das 3D-Dorf und die Agenten sehen weiter alles.{' '}
        {n90.data && (n90.data.seit ? `Gezählt wird seit ${datum(n90.data.seit)} – aussagekräftig nach ein paar Wochen.` : 'Noch nichts gezählt – schau in ein paar Wochen wieder rein.')}
      </p>
      {fehler && (
        <p className="fehler" role="alert">
          {fehler}
        </p>
      )}
      <table className="aufraeumen-tabelle">
        <thead>
          <tr>
            <th>Gebäude</th>
            <th>30 Tage</th>
            <th>90 Tage</th>
            <th>zuletzt</th>
            <th>ausblenden</th>
          </tr>
        </thead>
        <tbody>
          {liste.map((g) => {
            const k = `gebaeude:${g.id}`;
            const ausG = stand.gebaeude.includes(g.id);
            const reiterAus = stand.reiter.filter((r) => r.startsWith(`${g.id}/`)).length;
            return [
              <tr key={g.id} className={ausG ? 'ausgeblendet' : ''}>
                <td>
                  <button type="button" className="klein" aria-expanded={offen === g.id} onClick={() => setOffen(offen === g.id ? null : g.id)} title="Reiter zeigen">
                    {offen === g.id ? '▾' : '▸'} {g.symbol} {g.name}
                    {reiterAus > 0 && <span className="leise"> ({reiterAus} Reiter aus)</span>}
                  </button>
                </td>
                <td>{zahl(n30.data, k)}</td>
                <td>{zahl(n90.data, k)}</td>
                <td className="leise">{zuletzt(k) ? datum(zuletzt(k)!) : '–'}</td>
                <td>
                  <input type="checkbox" aria-label={`${g.name} ausblenden`} checked={ausG} onChange={(e) => void umschalten('gebaeude', g.id, e.target.checked)} />
                </td>
              </tr>,
              offen === g.id &&
                reiterFuer(g.id).map(([r, t]) => {
                  const rk = `${g.id}/${r}`;
                  return (
                    <tr key={rk} className={`aufraeumen-reiter${stand.reiter.includes(rk) ? ' ausgeblendet' : ''}`}>
                      <td>{t}</td>
                      <td>{zahl(n30.data, `reiter:${rk}`)}</td>
                      <td>{zahl(n90.data, `reiter:${rk}`)}</td>
                      <td className="leise">{zuletzt(`reiter:${rk}`) ? datum(zuletzt(`reiter:${rk}`)!) : '–'}</td>
                      <td>
                        <input type="checkbox" aria-label={`Reiter ${t} in ${g.name} ausblenden`} checked={stand.reiter.includes(rk)} onChange={(e) => void umschalten('reiter', rk, e.target.checked)} />
                      </td>
                    </tr>
                  );
                }),
            ];
          })}
        </tbody>
      </table>
      {seiten.length > 0 && (
        <details>
          <summary>Seiten (90 Tage)</summary>
          <ul className="aufraeumen-liste">
            {seiten.map((s) => (
              <li key={s.schluessel}>
                {s.schluessel.slice(6)} · {s.anzahl}× <span className="leise">zuletzt {datum(s.zuletzt)}</span>
              </li>
            ))}
          </ul>
        </details>
      )}
    </div>
  );
}
