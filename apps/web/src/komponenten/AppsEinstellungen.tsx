import { useEffect, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { APP_NAME, type AppInfo, type AppSchreiben, type AppTat, type AppVorlage } from '@dorf/shared';
import { api, ApiFehler } from '../api';
import { linkKlick, useOrt } from '../router';
import { Ikon } from '../apple/Ikon';

const fehlertext = (e: unknown) => (e instanceof ApiFehler ? e.message : String(e));
const zeit = (iso: string) => new Date(iso).toLocaleString('de-AT', { timeZone: 'Europe/Vienna', dateStyle: 'short', timeStyle: 'short' });

/** E262: Einstellungen → Apps – fremde Apps über MCP anschließen (Notion, Todoist, GitHub, Zapier oder eigene Adresse) */
export function AppsEinstellungen() {
  const qc = useQueryClient();
  const { suche } = useOrt();
  const q = useQuery({ queryKey: ['apps', 'werkzeuge'], queryFn: () => api<AppInfo[]>('/api/apps?werkzeuge=1') });
  const katalog = useQuery({ queryKey: ['apps', 'katalog'], queryFn: () => api<AppVorlage[]>('/api/apps/katalog'), staleTime: Infinity });
  const [neu, setNeu] = useState(false);
  const rueck = suche.get('apps');
  useEffect(() => {
    if (rueck) void qc.invalidateQueries({ queryKey: ['apps'] });
  }, [rueck, qc]);
  return (
    <div className="karte" id="apps" data-testid="apps">
      <h2>
        <Ikon e="🔌" /> Apps
      </h2>
      <p className="leise">
        Fremde Apps über MCP anschließen – ihre Werkzeuge bekommen der Bürgermeister (Schalter je App) und Aktionen mit{' '}
        <code>werkzeuge: [app:name]</code>. Jeder Aufruf steht im Log, Antworten gelten als Fremdinhalt.
      </p>
      <p className="apps-warnung" role="note">
        <Ikon e="⚠️" /> Schreiben wirkt sofort in der App (Standard „direkt“) – dafür gibt es <strong>kein Rückgängig</strong> im Dorf. Was
        geschrieben wurde, siehst du im Rathaus unter „Apps“ und in der Morgenzeitung. Vorsichtiger: je App „nur mit Freigabe“ oder „nie“.
      </p>
      {rueck === 'ok' && <p className="gut" role="status">Anmeldung geklappt.</p>}
      {rueck === 'fehler' && <p className="fehler" role="alert">Die Anmeldung hat nicht geklappt – versuch es nochmal (eine Anmeldung gilt 15 Minuten).</p>}
      {q.isError && <p className="fehler">{fehlertext(q.error)}</p>}
      {q.data?.length === 0 && !neu && <p className="leise">Noch keine App angeschlossen.</p>}
      <ul className="apps-liste">
        {q.data?.map((a) => <AppZeile key={a.name} app={a} />)}
      </ul>
      {neu ? (
        <AppNeu katalog={katalog.data ?? []} vorhanden={q.data?.map((a) => a.name) ?? []} fertig={() => setNeu(false)} />
      ) : (
        <button type="button" onClick={() => setNeu(true)}>
          + App anschließen
        </button>
      )}
    </div>
  );
}

function AppNeu({ katalog, vorhanden, fertig }: { katalog: AppVorlage[]; vorhanden: string[]; fertig: () => void }) {
  const qc = useQueryClient();
  const [vorlage, setVorlage] = useState<AppVorlage | null>(null);
  const [name, setName] = useState('');
  const [titel, setTitel] = useState('');
  const [url, setUrl] = useState('');
  const [anmeldung, setAnmeldung] = useState<'oauth' | 'token' | 'keine'>('token');
  const [token, setToken] = useState('');
  const [fehler, setFehler] = useState('');
  const [laeuft, setLaeuft] = useState(false);
  const waehlen = (v: AppVorlage | null) => {
    setVorlage(v);
    setName(v?.id ?? '');
    setTitel(v?.titel ?? '');
    setUrl(v?.url ?? 'https://');
    setAnmeldung(v?.anmeldung ?? 'token');
    setToken('');
    setFehler('');
  };
  const speichern = async () => {
    setFehler('');
    if (!APP_NAME.test(name)) return setFehler('Kurzname: Kleinbuchstaben, Ziffern und Bindestrich, mit Buchstabe vorn.');
    if (vorhanden.includes(name)) return setFehler('Diesen Kurznamen gibt es schon.');
    setLaeuft(true);
    try {
      await api('/api/apps', { body: { name, titel: titel || name, symbol: vorlage?.symbol ?? '🔌', url, anmeldung, ...(anmeldung === 'token' && token ? { token } : {}) } });
      await qc.invalidateQueries({ queryKey: ['apps'] });
      if (anmeldung === 'oauth') {
        const r = await api<{ url?: string }>(`/api/apps/${name}/anmelden`, { body: {} });
        if (r.url) {
          location.href = r.url;
          return;
        }
      }
      fertig();
    } catch (e) {
      setFehler(fehlertext(e));
    } finally {
      setLaeuft(false);
    }
  };
  return (
    <div className="apps-neu" data-testid="app-neu">
      <div className="apps-katalog" role="group" aria-label="Vorlage wählen">
        {katalog.map((v) => (
          <button key={v.id} type="button" className={vorlage?.id === v.id ? 'aktiv' : ''} onClick={() => waehlen(v)} disabled={vorhanden.includes(v.id)}>
            <Ikon e={v.symbol} /> {v.titel}
          </button>
        ))}
        <button type="button" className={vorlage === null && url ? 'aktiv' : ''} onClick={() => waehlen(null)}>
          Eigene Adresse …
        </button>
      </div>
      {(vorlage || url) && (
        <>
          {vorlage && (
            <p className="leise">
              {vorlage.hinweis}{' '}
              <a href={vorlage.doku} target="_blank" rel="noreferrer noopener">
                Anleitung des Anbieters
              </a>
            </p>
          )}
          <label>
            Kurzname <input value={name} onChange={(e) => setName(e.target.value.toLowerCase())} placeholder="z. B. linear" maxLength={24} />
          </label>
          <label>
            Titel <input value={titel} onChange={(e) => setTitel(e.target.value)} maxLength={60} />
          </label>
          <label>
            MCP-Adresse <input value={url} onChange={(e) => setUrl(e.target.value)} inputMode="url" spellCheck={false} />
          </label>
          <label>
            Anmeldung{' '}
            <select value={anmeldung} onChange={(e) => setAnmeldung(e.target.value as typeof anmeldung)}>
              <option value="oauth">Mit Konto anmelden (OAuth)</option>
              <option value="token">Token / API-Schlüssel</option>
              <option value="keine">Keine</option>
            </select>
          </label>
          {anmeldung === 'token' && (
            <label>
              Token <input type="password" value={token} onChange={(e) => setToken(e.target.value)} autoComplete="off" placeholder="wird nur auf dem Server gespeichert" />
            </label>
          )}
          {fehler && <p className="fehler">{fehler}</p>}
          <p className="formzeile">
            <button type="button" onClick={() => void speichern()} disabled={laeuft || !url}>
              {anmeldung === 'oauth' ? 'Anschließen und anmelden' : 'Anschließen'}
            </button>
            <button type="button" className="leise" onClick={fertig}>
              Abbrechen
            </button>
          </p>
        </>
      )}
    </div>
  );
}

function AppZeile({ app: a }: { app: AppInfo }) {
  const qc = useQueryClient();
  const [offen, setOffen] = useState(false);
  const [meldung, setMeldung] = useState('');
  const [token, setToken] = useState('');
  const neu = () => qc.invalidateQueries({ queryKey: ['apps'] });
  const tun = async (f: () => Promise<unknown>, ok?: string) => {
    setMeldung('');
    try {
      await f();
      if (ok) setMeldung(ok);
    } catch (e) {
      setMeldung(fehlertext(e));
    }
    await neu();
  };
  const aendern = (b: Partial<Pick<AppInfo, 'an' | 'buergermeister' | 'schreiben' | 'leseHinweiseVertrauen' | 'aus'>>) => {
    // sofort anzeigen (Häkchen springen nicht zurück), der Server bestätigt danach; laufende Abrufe mit altem Stand verwerfen
    void qc.cancelQueries({ queryKey: ['apps', 'werkzeuge'] });
    qc.setQueryData<AppInfo[]>(['apps', 'werkzeuge'], (alt) =>
      alt?.map((x) => (x.name !== a.name ? x : { ...x, ...b, werkzeuge: b.aus ? x.werkzeuge?.map((w) => ({ ...w, aus: b.aus!.includes(w.name) })) : x.werkzeuge })),
    );
    return tun(() => api(`/api/apps/${a.name}`, { methode: 'PATCH', body: b }));
  };
  const pruefen = () =>
    tun(async () => {
      const r = await api<{ ok: boolean; werkzeuge?: number; verworfen?: string[]; fehler?: string }>(`/api/apps/${a.name}/pruefen`, { body: {} });
      setMeldung(r.ok ? `Verbunden – ${r.werkzeuge} Werkzeuge${r.verworfen?.length ? `, ${r.verworfen.length} verworfen` : ''}.` : `Keine Verbindung: ${r.fehler}`);
    });
  const anmelden = () =>
    tun(async () => {
      const r = await api<{ url?: string }>(`/api/apps/${a.name}/anmelden`, { body: {} });
      if (r.url) location.href = r.url;
      else setMeldung('Schon angemeldet.');
    });
  const stand = !a.an ? 'aus' : a.verbunden ? (a.fehler ? 'teilweise' : 'ok') : 'fehlt';
  return (
    <li className={`app-zeile ${stand}`} data-testid={`app-${a.name}`}>
      <div className="app-kopf">
        <span className="anschluss-symbol" aria-hidden>
          <Ikon e={a.symbol} />
        </span>
        <button type="button" className="app-titel" onClick={() => setOffen(!offen)} aria-expanded={offen}>
          <strong>{a.titel}</strong>{' '}
          <span className="leise">
            {!a.an ? 'ausgeschaltet' : a.verbunden ? 'verbunden' : 'nicht angemeldet'}
            {a.werkzeuge ? ` · ${a.werkzeuge.length} Werkzeuge` : ''}
            {a.tatenHeute ? ` · ${a.tatenHeute} geschrieben (24 h)` : ''}
          </span>
        </button>
        <label className="schalter" title="Notschalter: aus = keine Werkzeuge, sofort">
          <input type="checkbox" checked={a.an} onChange={(e) => void aendern({ an: e.target.checked })} aria-label={`${a.titel} an`} /> an
        </label>
      </div>
      {a.fehler && <p className="fehler">{a.fehler}</p>}
      {meldung && <p className="leise" role="status">{meldung}</p>}
      {offen && (
        <div className="app-details">
          <p className="leise">
            <code>{a.url}</code> · Kurzname <code>{a.name}</code>
            {a.tokenAblauf && ` · Token bis ${zeit(a.tokenAblauf)} (erneuert sich selbst)`}
          </p>
          <label>
            <input type="checkbox" checked={a.buergermeister} onChange={(e) => void aendern({ buergermeister: e.target.checked })} /> Der Bürgermeister darf sie immer benutzen
          </label>
          <label>
            Schreiben{' '}
            <select value={a.schreiben} onChange={(e) => void aendern({ schreiben: e.target.value as AppSchreiben })}>
              <option value="direkt">direkt (kein Rückgängig)</option>
              <option value="freigabe">nur mit meiner Freigabe</option>
              <option value="nie">nie – nur lesen</option>
            </select>
          </label>
          <label>
            <input type="checkbox" checked={a.leseHinweiseVertrauen} onChange={(e) => void aendern({ leseHinweiseVertrauen: e.target.checked })} /> Der App glauben, welche
            Werkzeuge nur lesen (sonst gilt alles als schreibend)
          </label>
          <p className="formzeile">
            <button type="button" onClick={() => void pruefen()}>
              Verbindung prüfen
            </button>
            {a.anmeldung === 'oauth' && (
              <button type="button" onClick={() => void anmelden()}>
                {a.verbunden ? 'Neu anmelden' : 'Anmelden'}
              </button>
            )}
            {a.anmeldung !== 'keine' && a.verbunden && (
              <button type="button" onClick={() => void tun(() => api(`/api/apps/${a.name}/abmelden`, { body: {} }), 'Abgemeldet.')}>
                Abmelden
              </button>
            )}
            <button
              type="button"
              className="rot"
              onClick={() => {
                if (confirm(`${a.titel} entfernen? Die Anmeldung wird gelöscht.`)) void tun(() => api(`/api/apps/${a.name}`, { methode: 'DELETE' }));
              }}
            >
              Entfernen
            </button>
          </p>
          {a.anmeldung === 'token' && (
            <p className="formzeile">
              <input type="password" value={token} onChange={(e) => setToken(e.target.value)} placeholder={a.verbunden ? 'Neuen Token setzen' : 'Token eintragen'} autoComplete="off" aria-label="Token" />
              <button
                type="button"
                disabled={!token}
                onClick={() =>
                  void tun(async () => {
                    await api(`/api/apps/${a.name}/token`, { methode: 'PUT', body: { token } });
                    setToken('');
                  }, 'Token gespeichert.')
                }
              >
                Speichern
              </button>
            </p>
          )}
          {a.werkzeuge && a.werkzeuge.length > 0 && (
            <details className="app-werkzeuge">
              <summary>Werkzeuge ({a.werkzeuge.filter((w) => !w.aus).length} von {a.werkzeuge.length} an)</summary>
              <ul>
                {a.werkzeuge.map((w) => (
                  <li key={w.name}>
                    <label>
                      <input
                        type="checkbox"
                        checked={!w.aus}
                        onChange={(e) => void aendern({ aus: e.target.checked ? a.aus.filter((x) => x !== w.name) : [...a.aus, w.name] })}
                      />{' '}
                      <code>{w.name}</code> <span className={`abzeichen ${w.lesend ? 'gut' : ''}`}>{w.lesend ? 'liest' : 'schreibt'}</span>
                    </label>
                    {w.beschreibung && <div className="leise app-werkzeug-text">{w.beschreibung.slice(0, 240)}</div>}
                  </li>
                ))}
              </ul>
            </details>
          )}
        </div>
      )}
    </li>
  );
}

/** E262: Rathaus → Apps – was Agenten in fremden Apps geschrieben haben (ohne Rückgängig) */
export function AppTaten() {
  const [tage, setTage] = useState(14);
  const q = useQuery({ queryKey: ['apps', 'taten', tage], queryFn: () => api<AppTat[]>(`/api/apps/taten?tage=${tage}`) });
  return (
    <div className="karte" data-testid="app-taten">
      <h2>
        <Ikon e="🔌" /> In deinen Apps geschrieben
      </h2>
      <p className="leise">
        Jede schreibende Aktion eines Agenten in Notion, Todoist & Co. Rückgängig geht hier nicht – das machst du in der App selbst. Apps verwaltest du unter{' '}
        <a href="/einstellungen?bereich=apps#apps" onClick={linkKlick}>Einstellungen → Apps</a>.
      </p>
      <label>
        Zeitraum{' '}
        <select value={tage} onChange={(e) => setTage(Number(e.target.value))}>
          <option value={1}>24 Stunden</option>
          <option value={7}>7 Tage</option>
          <option value={14}>14 Tage</option>
          <option value={90}>90 Tage</option>
        </select>
      </label>
      {q.isError && <p className="fehler">{fehlertext(q.error)}</p>}
      {q.data?.length === 0 && <p className="leise">Nichts geschrieben.</p>}
      <ul className="app-taten">
        {q.data?.map((t) => (
          <li key={t.id} className={t.ok ? '' : 'fehlgeschlagen'}>
            <div>
              <strong>{t.app}</strong> · <code>{t.werkzeug}</code> · {t.gebaeude}
              {t.weg === 'freigabe' && ' · mit Freigabe'}
              {!t.ok && <span className="abzeichen">Fehler</span>}
              <span className="leise"> · {zeit(t.zeit)}</span>
              {t.chatId && (
                <>
                  {' '}
                  · <a href={`/chats/${t.chatId}`} onClick={linkKlick}>
                    Chat
                  </a>
                </>
              )}
            </div>
            <details>
              <summary className="leise">Eingabe und Antwort</summary>
              <pre className="app-tat-text">{t.eingabe}</pre>
              <pre className="app-tat-text">{t.ergebnis}</pre>
            </details>
          </li>
        ))}
      </ul>
    </div>
  );
}
