// E265: „Wartet auf dich“ – eine Seite für alles, was gerade Leifs Zug ist: Freigaben, Rückfragen der Agenten,
// neue oder fehlgeschlagene Ergebnisse und heute fällige/überfällige To-dos. Alles lässt sich hier direkt erledigen.
import { useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import type { WartetAuf } from '@dorf/shared';
import { api, ApiFehler } from '../api';
import { linkKlick } from '../router';
import { ort, tagPlus } from '../komponenten/MarktKalender';

function zeitText(zeit: string | number): string {
  const ms = typeof zeit === 'number' ? zeit : Date.parse(zeit);
  const min = Math.round((Date.now() - ms) / 60_000);
  if (min < 1) return 'gerade eben';
  if (min < 60) return `vor ${min} min`;
  if (min < 24 * 60) return `vor ${Math.round(min / 60)} h`;
  return new Date(ms).toLocaleDateString('de-AT', { day: 'numeric', month: 'numeric' });
}

export function WartetSeite() {
  const qc = useQueryClient();
  const w = useQuery({ queryKey: ['wartet'], queryFn: () => api<WartetAuf>('/api/wartet') });
  const [fehler, setFehler] = useState('');
  const [hinweis, setHinweis] = useState('');
  const heute = ort(new Date().toISOString()).tag;

  const tun = async (f: () => Promise<unknown>, ok?: string) => {
    setFehler('');
    try {
      await f();
      if (ok) setHinweis(ok);
    } catch (e) {
      setFehler(e instanceof ApiFehler || e instanceof Error ? e.message : String(e));
    } finally {
      void qc.invalidateQueries({ queryKey: ['wartet'] });
      void qc.invalidateQueries({ queryKey: ['chats'] });
      void qc.invalidateQueries({ queryKey: ['liste'] });
    }
  };

  if (w.isLoading) return <p className="leise">Lade …</p>;
  if (w.error || !w.data) return <p className="fehler">Konnte nicht laden: {String(w.error)}</p>;
  const d = w.data;

  return (
    <section className="wartet" aria-label="Wartet auf dich">
      <h1>Wartet auf dich {d.gesamt > 0 && <span className="ungelesen-zahl">{d.gesamt}</span>}</h1>
      {fehler && <p className="fehler" role="alert">{fehler}</p>}
      {hinweis && (
        <p className="leise" role="status">
          {hinweis}
        </p>
      )}
      {d.gesamt === 0 && (
        <div className="karte wartet-leer" data-testid="wartet-leer">
          <p>Nichts wartet auf dich. 🎉</p>
          <p className="leise">
            <a href="/heute" onClick={linkKlick}>
              Zu „Mein Tag“
            </a>
          </p>
        </div>
      )}

      {d.wochenreview && (
        <a className="karte wartet-gruppe planen-hinweis" href="/wochenreview" onClick={linkKlick} data-testid="wartet-wochenreview">
          🗓️ <strong>Wochenreview</strong> – 10 Minuten für die Woche ab {new Date(`${d.wochenreview}T12:00:00Z`).toLocaleDateString('de-AT', { day: 'numeric', month: 'numeric', timeZone: 'UTC' })} →
        </a>
      )}

      {d.freigaben.length > 0 && (
        <div className="karte wartet-gruppe" data-testid="wartet-freigaben">
          <h2>Freigaben ({d.freigaben.length})</h2>
          <ul>
            {d.freigaben.map((f) => (
              <li key={f.id}>
                <span className="wartet-titel">{f.titel}</span>
                <span className="leise"> · {f.gebaeude} · {zeitText(f.erstellt)}</span>
              </li>
            ))}
          </ul>
          <a className="knopf" href="/gebaeude/Rathaus?reiter=freigaben" onClick={linkKlick}>
            Freigaben ansehen
          </a>
        </div>
      )}

      {d.rueckfragen.length > 0 && (
        <div className="karte wartet-gruppe" data-testid="wartet-rueckfragen">
          <h2>Rückfragen ({d.rueckfragen.length})</h2>
          <ul>
            {d.rueckfragen.map((r) => (
              <li key={r.id} className="wartet-frage">
                <div>
                  <strong>{r.frage}</strong>
                  <span className="leise">
                    {' '}
                    · {r.gebaeude} ·{' '}
                    <a href={`/chats/${r.chatId}`} onClick={linkKlick}>
                      {r.chatTitel}
                    </a>
                  </span>
                </div>
                {r.optionen.length > 0 && (
                  <div className="wartet-knoepfe">
                    {r.optionen.map((o, nr) => (
                      <button key={nr} type="button" onClick={() => void tun(() => api(`/api/rueckfragen/${r.id}`, { body: { nr } }), `Geantwortet: ${o}`)}>
                        {o}
                      </button>
                    ))}
                  </div>
                )}
                <a href={`/chats/${r.chatId}`} onClick={linkKlick} className="leise">
                  Im Chat antworten →
                </a>
              </li>
            ))}
          </ul>
        </div>
      )}

      {d.ergebnisse.length > 0 && (
        <div className="karte wartet-gruppe" data-testid="wartet-ergebnisse">
          <h2>
            Neue Ergebnisse ({d.ergebnisse.length})
            <button type="button" className="klein" onClick={() => void tun(() => Promise.all(d.ergebnisse.map((e) => api(`/api/chats/${e.chatId}/gelesen`, { body: {} }))))}>
              Alle gesehen
            </button>
          </h2>
          <ul>
            {d.ergebnisse.map((e) => (
              <li key={e.chatId} className={e.fehler ? 'wartet-fehler' : ''}>
                <div>
                  <a href={`/chats/${e.chatId}`} onClick={linkKlick} className="wartet-titel">
                    {e.fehler ? '⚠️ ' : ''}
                    {e.titel}
                  </a>
                  <span className="leise"> · {e.gebaeude} · {zeitText(e.zeit)}</span>
                </div>
                {e.vorschau && <p className="leise wartet-vorschau">{e.vorschau}</p>}
                <button type="button" className="klein" aria-label={`${e.titel} gesehen`} onClick={() => void tun(() => api(`/api/chats/${e.chatId}/gelesen`, { body: {} }))}>
                  Gesehen
                </button>
              </li>
            ))}
          </ul>
        </div>
      )}

      {d.faellig.length > 0 && (
        <div className="karte wartet-gruppe" data-testid="wartet-faellig">
          <h2>Fällig ({d.faellig.length})</h2>
          <ul>
            {d.faellig.map((t) => (
              <li key={t.pfad} className={t.ueberfaellig ? 'wartet-ueberfaellig' : ''}>
                <span className="wartet-titel">
                  {t.wichtig ? '⭐ ' : ''}
                  {t.titel}
                </span>
                <span className="leise"> · {t.ueberfaellig ? `überfällig seit ${t.faellig}` : 'heute'}</span>
                <span className="wartet-knoepfe">
                  <button
                    type="button"
                    aria-label={`${t.titel} erledigt`}
                    onClick={() => void tun(() => api('/api/todos', { methode: 'PATCH', body: { pfad: t.pfad, basisVersion: t.version, erledigt: true } }))}
                  >
                    ✓ Erledigt
                  </button>
                  <button
                    type="button"
                    aria-label={`${t.titel} auf morgen`}
                    onClick={() => void tun(() => api('/api/todos', { methode: 'PATCH', body: { pfad: t.pfad, basisVersion: t.version, faellig: tagPlus(heute, 1) } }))}
                  >
                    Morgen
                  </button>
                </span>
              </li>
            ))}
          </ul>
        </div>
      )}
    </section>
  );
}
