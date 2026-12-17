import { lazy, Suspense, useEffect, useState, type ReactNode } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import QRCode from 'qrcode';
import type { Anschluss, GeraetInfo, GeraetKopplung, Ich, Konflikt, ProgrammeInfo, SitzungInfo } from '@dorf/shared';
import { istProgramm } from '../programm/desktop';
import { amPc } from '../programm/edgar';
import { ausfuehren } from '../befehle/befehle';
import { api, ApiFehler } from '../api';
import { bibliothekUrl, linkKlick, navigieren, useOrt } from '../router';
import { updateInstallieren, updateSuchen } from '../aktualisierung';
import { AussehenEinstellungen } from '../komponenten/AussehenEinstellungen';
import { AppsEinstellungen } from '../komponenten/AppsEinstellungen';
import { VorlagenEinstellungen } from '../komponenten/VorlagenEinstellungen';
import { AufraeumenEinstellungen } from '../komponenten/AufraeumenEinstellungen';
// E261: Tastenkürzel (zieht die Gebäude-Reiter nach – erst laden, wenn die Einstellungen offen sind)
const TastenEinstellungen = lazy(() => import('../befehle/TastenEinstellungen').then((m) => ({ default: m.TastenEinstellungen })));
import { useDesign } from '../apple/design';
import { Ikon, IkonText, Symbol } from '../apple/Ikon';
import type { SymbolName } from '../apple/symbole';

const fehlertext = (e: unknown) => (e instanceof ApiFehler ? e.message : String(e));
const zeit = (iso: string) => new Date(iso).toLocaleString('de-AT', { dateStyle: 'short', timeStyle: 'short' });

const zeitText = (iso: string) => new Date(iso).toLocaleString('de-AT', { timeZone: 'Europe/Vienna', day: 'numeric', month: 'numeric', year: '2-digit', hour: '2-digit', minute: '2-digit' });

export function Einstellungen() {
  // E240: in der Apple-Oberfläche als Liste wie die Einstellungen-App (gleiche Bausteine)
  if (useDesign() === 'apple') return <AppleEinstellungen />;
  return <DorfEinstellungen />;
}

function abmelden(qc: ReturnType<typeof useQueryClient>) {
  return async () => {
    await api('/api/abmeldung', { body: {} });
    qc.clear();
    location.href = '/';
  };
}

function DorfEinstellungen() {
  const qc = useQueryClient();
  const ich = useQuery({ queryKey: ['ich'], queryFn: () => api<Ich>('/api/ich') });

  useEffect(() => {
    if (location.hash) document.querySelector(location.hash)?.scrollIntoView();
  }, []);

  return (
    <section className="einstellungen">
      <h1>Einstellungen</h1>
      <p className="leise">
        Neu hier oder neu sortieren? <a href="/anleitung" onClick={linkKlick}>So nutzt du das Dorf</a>
      </p>
      <p className="leise">
        <a href="/paketwerk" onClick={linkKlick}>
          <Ikon e="🧪" /> Paketwerk (Pakete für den Rechenraum)
        </a>
      </p>
      <AussehenEinstellungen />
      <Suspense fallback={<p className="leise">Lade Tastenkürzel …</p>}>
        <TastenEinstellungen />
      </Suspense>
      <Anschluesse />
      <AppsEinstellungen />
      <VorlagenEinstellungen />
      <AufraeumenEinstellungen />
      <Konflikte />
      <Sitzungen />
      <Geraete />
      <Zweitfaktor aktiv={!!ich.data?.totpAktiv} />
      <PasswortAendern />
      <Programme />
      <div className="karte">
        <h2>Abmelden</h2>
        <button onClick={abmelden(qc)}>Auf diesem Gerät abmelden</button>
        {/* E179: Stand des Dorfs (Server) und dieser Seite – unterscheiden sie sich, hängt eine alte Fassung im Zwischenspeicher */}
        <p className="leise">
          Dorf-Stand {ich.data?.version} · diese Seite gebaut am {zeitText(__BAU_ZEIT__)}
        </p>
        <UpdateKnopf />
      </div>
    </section>
  );
}

/** E240: Bereiche der Einstellungen in der Apple-Oberfläche (Liste → Bereich; am breiten Bildschirm nebeneinander) */
type Bereich = { id: string; titel: string; symbol: SymbolName; farbe: string; inhalt: () => React.ReactNode };

function AppleEinstellungen() {
  const qc = useQueryClient();
  const { suche } = useOrt();
  const ich = useQuery({ queryKey: ['ich'], queryFn: () => api<Ich>('/api/ich') });
  const an = useQuery({ queryKey: ['anschluesse'], queryFn: () => api<Anschluss[]>('/api/anschluesse') });
  const ko = useQuery({ queryKey: ['konflikte'], queryFn: () => api<Konflikt[]>('/api/vault/konflikte') });
  const [breit, setBreit] = useState(() => window.matchMedia?.('(min-width: 1100px)').matches ?? false);
  useEffect(() => {
    const m = window.matchMedia?.('(min-width: 1100px)');
    const f = () => setBreit(m.matches);
    m?.addEventListener?.('change', f);
    // alte Sprungmarken (#konflikte, #anschluesse, #aussehen …) führen in den Bereich
    if (location.hash && !new URLSearchParams(location.search).has('bereich')) navigieren(`/einstellungen?bereich=${encodeURIComponent(location.hash.slice(1))}`, true);
    return () => m?.removeEventListener?.('change', f);
  }, []);
  const offen = an.data?.filter((a) => !a.ok).length ?? 0;
  const bereiche: (Bereich & { wert?: string })[][] = [
    [
      { id: 'aussehen', titel: 'Aussehen', symbol: 'pinsel', farbe: 'blau', inhalt: () => <AussehenEinstellungen /> },
      {
        id: 'tasten',
        titel: 'Tastenkürzel',
        symbol: 'befehl',
        farbe: 'grau',
        inhalt: () => (
          <Suspense fallback={<p className="leise">Lade …</p>}>
            <TastenEinstellungen />
          </Suspense>
        ),
      },
      { id: 'anschluesse', titel: 'Anschlüsse', symbol: 'stecker', farbe: 'gruen', inhalt: () => <Anschluesse />, wert: an.data ? (offen ? `${offen} offen` : 'alle') : undefined },
      { id: 'apps', titel: 'Apps (MCP)', symbol: 'stecker', farbe: 'lila', inhalt: () => <AppsEinstellungen /> },
      { id: 'vorlagen', titel: 'Auftrags-Vorlagen', symbol: 'liste', farbe: 'blau', inhalt: () => <VorlagenEinstellungen /> },
      { id: 'aufraeumen', titel: 'Aufräumen', symbol: 'liste', farbe: 'grau', inhalt: () => <AufraeumenEinstellungen /> },
      { id: 'konflikte', titel: 'Konflikte', symbol: 'warnung', farbe: 'orange', inhalt: () => <Konflikte />, wert: ko.data ? String(ko.data.length) : undefined },
    ],
    [
      { id: 'sitzungen', titel: 'Angemeldete Geräte', symbol: 'personen', farbe: 'indigo', inhalt: () => <Sitzungen /> },
      { id: 'geraete', titel: 'Edgar & Geräte', symbol: 'handy', farbe: 'tuerkis', inhalt: () => <Geraete /> },
      { id: 'zweitfaktor', titel: 'Zweiter Faktor', symbol: 'schild', farbe: 'gruen', inhalt: () => <Zweitfaktor aktiv={!!ich.data?.totpAktiv} />, wert: ich.data ? (ich.data.totpAktiv ? 'Aktiv' : 'Aus') : undefined },
      { id: 'passwort', titel: 'Passwort', symbol: 'schloss', farbe: 'grau', inhalt: () => <PasswortAendern /> },
    ],
    [
      { id: 'programme', titel: 'Programme für Mac und Windows', symbol: 'laptop', farbe: 'blau', inhalt: () => <Programme /> },
      {
        id: 'ueber',
        titel: 'Über das Dorf',
        symbol: 'info',
        farbe: 'grau',
        inhalt: () => (
          <div className="karte">
            <p className="leise">
              Dorf-Stand {ich.data?.version} · diese Seite gebaut am {zeitText(__BAU_ZEIT__)}
            </p>
            <UpdateKnopf />
          </div>
        ),
      },
    ],
  ];
  const alle = bereiche.flat();
  const gewaehlt = alle.find((b) => b.id === suche.get('bereich')) ?? (breit ? alle[0] : undefined);
  const zelle = (b: Bereich & { wert?: string }) => (
    <a
      key={b.id}
      href={`/einstellungen?bereich=${b.id}`}
      onClick={(e) => {
        e.preventDefault();
        navigieren(`/einstellungen?bereich=${b.id}`, breit);
      }}
      className={`a-zelle${breit && gewaehlt?.id === b.id ? ' gewaehlt' : ''}`}
      aria-current={gewaehlt?.id === b.id ? 'page' : undefined}
    >
      <span className={`a-zelle-symbol a-farbe-${b.farbe}`}>
        <Symbol name={b.symbol} />
      </span>
      <span className="a-zelle-text">{b.titel}</span>
      {b.wert && <span className="a-zelle-wert">{b.wert}</span>}
      <Symbol name="pfeil_rechts" groesse="0.95rem" />
    </a>
  );
  const liste = (
    <div className="a-einstellungen-liste">
      <section className="a-abschnitt">
        <div className="a-gruppe">
          <div className="a-profil">
            <img src="/favicon.svg" alt="" width={56} height={56} />
            <div>
              <strong>Agentendorf</strong>
              <span className="leise">Leifs Dorf · {location.host}</span>
            </div>
          </div>
        </div>
      </section>
      {bereiche.map((g, i) => (
        <section key={i} className="a-abschnitt">
          <div className="a-gruppe">{g.map(zelle)}</div>
        </section>
      ))}
      <section className="a-abschnitt">
        <div className="a-gruppe">
          <a href="/paketwerk" onClick={linkKlick} className="a-zelle">
            <span className="a-zelle-symbol a-farbe-braun">
              <Symbol name="paket" />
            </span>
            <span className="a-zelle-text">
              Paketwerk <small>Pakete für den Rechenraum</small>
            </span>
            <Symbol name="pfeil_rechts" groesse="0.95rem" />
          </a>
          <a href="/anleitung" onClick={linkKlick} className="a-zelle">
            <span className="a-zelle-symbol a-farbe-tuerkis">
              <Symbol name="kompass" />
            </span>
            <span className="a-zelle-text">So nutzt du das Dorf</span>
            <Symbol name="pfeil_rechts" groesse="0.95rem" />
          </a>
        </div>
      </section>
      <section className="a-abschnitt">
        <div className="a-gruppe">
          <button type="button" className="a-zelle rot" onClick={abmelden(qc)}>
            Auf diesem Gerät abmelden
          </button>
        </div>
      </section>
    </div>
  );
  return (
    <section className="einstellungen a-einstellungen">
      {(!gewaehlt || breit) && <h1>Einstellungen</h1>}
      <div className="a-einstellungen-raster">
        {(!gewaehlt || breit) && liste}
        {gewaehlt && (
          <section className="a-einstellungen-bereich" aria-label={gewaehlt.titel}>
            {!breit && (
              <button type="button" className="a-zurueck" onClick={() => (history.length > 1 ? history.back() : navigieren('/einstellungen'))}>
                <Symbol name="pfeil_links" /> Einstellungen
              </button>
            )}
            {breit ? <h2>{gewaehlt.titel}</h2> : <h1>{gewaehlt.titel}</h1>}
            {gewaehlt.inhalt()}
          </section>
        )}
      </div>
    </section>
  );
}

/** Updates von Hand (19.11.): Leif weiß, wann er deployt hat – kein automatisches Prüfen mehr */
function UpdateKnopf() {
  const [stand, setStand] = useState<'' | 'sucht' | 'neu' | 'aktuell' | 'offline' | 'entwicklung'>('');
  const suchen = async () => {
    setStand('sucht');
    const r = await updateSuchen();
    setStand(r);
    if (r === 'neu') await updateInstallieren();
  };
  return (
    <p className="formzeile" role="status">
      <button type="button" onClick={() => void suchen()} disabled={stand === 'sucht' || stand === 'neu'}>
        <Ikon e="🔄" /> Nach Update suchen
      </button>
      <span className="leise">
        {stand === 'sucht' && 'Frage das Dorf …'}
        {stand === 'neu' && 'Neue Version gefunden – lädt neu …'}
        {stand === 'aktuell' && 'Du hast schon die neueste Version.'}
        {stand === 'offline' && 'Das Dorf ist gerade nicht erreichbar.'}
        {stand === 'entwicklung' && 'Entwicklungsserver – hier gibt es nichts zu aktualisieren.'}
      </span>
    </p>
  );
}

/** E109: Was ist verbunden, was fehlt – mit dem Befehl auf dem Server zum Kopieren */
function Anschluesse() {
  const q = useQuery({ queryKey: ['anschluesse'], queryFn: () => api<Anschluss[]>('/api/anschluesse') });
  const [kopiert, setKopiert] = useState('');
  const fehlen = q.data?.filter((a) => !a.ok) ?? [];
  return (
    <div className="karte" id="anschluesse">
      <h2>
        Anschlüsse {q.data && (fehlen.length ? <span className="abzeichen">{fehlen.length} offen</span> : <span className="abzeichen gut">alles verbunden</span>)}
      </h2>
      {q.isError && <p className="fehler">{q.error.message}</p>}
      <ul className="anschluesse">
        {q.data?.map((a) => (
          <li key={a.name} className={a.ok ? 'ok' : a.teilweise ? 'teilweise' : 'fehlt'}>
            <span className="anschluss-symbol" aria-hidden>
              <Ikon e={a.symbol} />
            </span>
            <div className="anschluss-text">
              <strong>{a.name}</strong> <span className="anschluss-stand">
                <IkonText text={a.ok ? '✓ verbunden' : a.teilweise ? '◐ teilweise' : '✗ fehlt'} />
              </span>
              <div className="leise">{a.wofuer}</div>
              {!a.ok && (
                <div className="anschluss-befehl">
                  {a.hinweis && <div>{a.hinweis}</div>}
                  Auf dem Server: <code>{a.befehl}</code>{' '}
                  <button
                    type="button"
                    className="klein"
                    onClick={() => void navigator.clipboard?.writeText(a.befehl).then(() => setKopiert(a.befehl))}
                    aria-label={`Befehl kopieren: ${a.befehl}`}
                  >
                    {kopiert === a.befehl ? <IkonText text="✓ kopiert" /> : 'kopieren'}
                  </button>
                </div>
              )}
            </div>
          </li>
        ))}
      </ul>
    </div>
  );
}

/** Etappe 6: Programme für Mac und Windows – Download (die CI liefert sie mit dem Deploy) */
function Programme() {
  const p = useQuery({ queryKey: ['programme'], queryFn: () => api<ProgrammeInfo>('/api/programme') });
  return (
    <div className="karte" id="programme">
      <h2>Programme für Mac und Windows</h2>
      {istProgramm() && <p className="hinweis">Du benutzt gerade das Programm. Updates kommen von selbst.</p>}
      {p.data && !p.data.vorhanden && <p className="leise">Noch keine Programme gebaut – sie kommen mit dem nächsten Deploy.</p>}
      {p.data?.vorhanden && (
        <>
          <p className="leise">
            Programm-Hülle Version {p.data.version}
            {p.data.erstellt ? ` vom ${zeit(p.data.erstellt)}` : ''} – sie wird nur neu gebaut, wenn sich am Programm selbst etwas ändert; alle Inhalte kommen immer frisch vom Dorf. Das Programm öffnet dein Dorf in einem eigenen Fenster – mit Meldungen, Symbol in der Leiste,
            Schnelleingabe (Strg/⌘ + Umschalt + Leertaste) und Autostart. Updates installiert es selbst.
          </p>
          <div className="programme-knoepfe">
            {p.data.mac && (
              <a className="knopf haupt-link" href={p.data.mac.url} download>
                <Ikon e="🍎" /> Mac (Apple Silicon)
              </a>
            )}
            {p.data.windows && (
              <a className="knopf haupt-link" href={p.data.windows.url} download>
                <Ikon e="🪟" /> Windows
              </a>
            )}
          </div>
          <details>
            <summary>Erster Start (die Programme sind nicht signiert)</summary>
            <ul>
              <li>
                <strong>Mac:</strong> .dmg öffnen, „Agentendorf“ in „Programme“ ziehen. Beim ersten Start meldet macOS „nicht verifiziert“: Systemeinstellungen →
                Datenschutz &amp; Sicherheit → ganz unten „Dennoch öffnen“. Danach startet es normal.
              </li>
              <li>
                <strong>Windows:</strong> Installer starten. Zeigt Windows „Der Computer wurde durch Windows geschützt“: „Weitere Informationen“ → „Trotzdem ausführen“.
              </li>
              <li>Beim ersten Start fragt das Programm nach deiner Dorf-Adresse ({location.origin}) – danach meldest du dich wie im Browser an.</li>
            </ul>
          </details>
        </>
      )}
    </div>
  );
}

function Konflikte() {
  const k = useQuery({ queryKey: ['konflikte'], queryFn: () => api<Konflikt[]>('/api/vault/konflikte') });
  return (
    <div className="karte" id="konflikte">
      <h2>Konflikte zwischen Geräten</h2>
      {k.data?.length === 0 && <p className="leise">Keine Konflikte. <Ikon e="👍" /></p>}
      {k.data && k.data.length > 0 && (
        <>
          <p>
            Diese Dateien wurden auf zwei Geräten gleichzeitig geändert. Nichts wurde überschrieben: Öffne beide Fassungen, übernimm, was du
            brauchst, und lösche dann die Konfliktkopie.
          </p>
          <ul>
            {k.data.map((x) => (
              <li key={x.pfad}>
                <a href={bibliothekUrl(x.pfad)} onClick={linkKlick}>
                  {x.pfad}
                </a>{' '}
                ↔{' '}
                <a href={bibliothekUrl(x.original)} onClick={linkKlick}>
                  {x.original}
                </a>{' '}
                <span className="leise">
                  ({x.quelle === 'syncthing' ? 'Syncthing' : 'Dorf'}, {zeit(x.geaendert)})
                </span>
              </li>
            ))}
          </ul>
        </>
      )}
    </div>
  );
}

function Sitzungen() {
  const qc = useQueryClient();
  const s = useQuery({ queryKey: ['sitzungen'], queryFn: () => api<SitzungInfo[]>('/api/sitzungen') });
  const [fehler, setFehler] = useState('');
  const neu = () => qc.invalidateQueries({ queryKey: ['sitzungen'] });
  return (
    <div className="karte">
      <h2>Angemeldete Geräte</h2>
      {fehler && <p className="fehler">{fehler}</p>}
      <table className="tabelle">
        <thead>
          <tr>
            <th>Gerät</th>
            <th>Zuletzt</th>
            <th>IP</th>
            <th />
          </tr>
        </thead>
        <tbody>
          {s.data?.map((x) => (
            <tr key={x.id}>
              <td title={x.geraet}>
                {geraetKurz(x.geraet)} {x.aktuell && <span className="abzeichen">dieses Gerät</span>}
              </td>
              <td>{zeit(x.zuletzt)}</td>
              <td>{x.ip}</td>
              <td>
                {!x.aktuell && (
                  <button
                    onClick={() =>
                      api(`/api/sitzungen/${x.id}`, { methode: 'DELETE' })
                        .then(neu)
                        .catch((e) => setFehler(fehlertext(e)))
                    }
                  >
                    Abmelden
                  </button>
                )}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
      <button
        onClick={() =>
          api('/api/sitzungen/andere-beenden', { body: {} })
            .then(neu)
            .catch((e) => setFehler(fehlertext(e)))
        }
      >
        Alle anderen Geräte abmelden
      </button>
    </div>
  );
}

/** E308/E309: Edgar einrichten – Edgar ist ein eigenes Programm (Edgar.exe), unabhängig vom Agentendorf-Programm */
function EdgarEinrichten({ codeHolen, code }: { codeHolen: () => void; code: ReactNode }) {
  const [pc] = useState(amPc);
  const p = useQuery({ queryKey: ['programme'], queryFn: () => api<ProgrammeInfo>('/api/programme') });
  const datei = p.data?.edgar;
  return (
    <div className="karte" id="edgar">
      <h2>Edgar</h2>
      <p className="leise">
        Edgar ist dein Assistent am PC – ein eigenes Programm, das neben dem Agentendorf läuft (auch ohne es). Er denkt mit deinem Claude-Abo, bedient das Dorf mit einem eigenen Schlüssel und – wenn du es erlaubst – deinen PC. Sein Gedächtnis steht in{' '}
        <code>Rathaus/edgar/memory.md</code>, wie er sein soll, schreibst du in <code>Rathaus/edgar/personality.md</code>.
      </p>
      <ol className="edgar-schritte">
        <li>
          <b>Edgar installieren:</b>{' '}
          {datei ? (
            <a className="knopf" href={datei.url} download data-testid="edgar-download">
              Edgar für Windows herunterladen
            </a>
          ) : (
            <span className="leise">Der Installer kommt mit dem nächsten Deploy.</span>
          )}{' '}
          und starten (Windows warnt, weil er nicht signiert ist: „Weitere Informationen“ → „Trotzdem ausführen“).
        </li>
        <li>
          <b>Claude Code mit deinem Abo:</b> in PowerShell <code>irm https://claude.ai/install.ps1 | iex</code>, dann einmal <code>claude</code> starten und anmelden. Meldet der Installer „not in your PATH“, findet Edgar
          claude trotzdem – zum Anmelden dann <code>&amp; &quot;$env:USERPROFILE\.local\bin\claude.exe&quot;</code> eingeben.
        </li>
        <li>
          <b>Koppeln:</b> <button type="button" onClick={codeHolen}>Code holen</button> – Edgar fragt beim ersten Start nach Dorf-Adresse <code>{window.location.host}</code> und Code.
        </li>
        <li>
          <b>Auf den Edge:</b> Läuft der Edge als erweiterter Bildschirm, legt sich Edgar beim Start randlos darauf. Er startet beim Anmelden von selbst (abschaltbar über sein Symbol in der Taskleiste).
        </li>
      </ol>
      {code}
      {pc && (
        <button type="button" onClick={() => ausfuehren('edge.fenster')}>
          Edgar öffnen
        </button>
      )}
    </div>
  );
}

/** E182: Cardputer koppeln (Code 6 Ziffern, 5 min, einmalig) und gekoppelte Geräte sperren */
function Geraete() {
  const qc = useQueryClient();
  const [kopplung, setKopplung] = useState<GeraetKopplung | null>(null);
  const [jetzt, setJetzt] = useState(() => Date.now());
  const [fehler, setFehler] = useState('');
  const rest = kopplung ? Math.max(0, Math.round((Date.parse(kopplung.gueltigBis) - jetzt) / 1000)) : 0;
  // solange ein Code angezeigt wird, nachsehen, ob das Gerät schon gekoppelt ist
  const g = useQuery({ queryKey: ['geraete'], queryFn: () => api<GeraetInfo[]>('/api/geraete'), refetchInterval: kopplung && rest > 0 ? 3000 : false });
  const anzahl = g.data?.length ?? 0;
  const [anzahlBeiCode, setAnzahlBeiCode] = useState(0);
  const gekoppelt = !!kopplung && anzahl > anzahlBeiCode;
  useEffect(() => {
    if (!kopplung || gekoppelt) return;
    const t = setInterval(() => setJetzt(Date.now()), 1000);
    return () => clearInterval(t);
  }, [kopplung, gekoppelt]);
  const neu = () => qc.invalidateQueries({ queryKey: ['geraete'] });
  // E308: Wo der Code geholt wurde (Edgar-Kasten oder Geräte), dort steht er auch
  const [vonEdgar, setVonEdgar] = useState(false);
  const codeHolen = (edgar: boolean) =>
    api<GeraetKopplung>('/api/geraete/kopplung', { body: {} })
      .then((k) => {
        setFehler('');
        setAnzahlBeiCode(anzahl);
        setJetzt(Date.now());
        setVonEdgar(edgar);
        setKopplung(k);
      })
      .catch((e) => setFehler(fehlertext(e)));
  const codeAnzeige = (
    <>
      {kopplung && !gekoppelt && rest > 0 && (
        <div className="kopplung" role="status">
          <div className="kopplung-code" aria-label="Kopplungscode">
            {kopplung.code}
          </div>
          <div className="leise">
            noch {Math.floor(rest / 60)}:{String(rest % 60).padStart(2, '0')} gültig, nur einmal
          </div>
          <p>
            Am Cardputer: <b>Agentendorf → Einstellungen → Koppeln</b>, als Dorf-Adresse <code>{window.location.host}</code> und dann diesen Code eintippen. Für Edgar: im Programm Edgar Code und Adresse eintragen.
          </p>
        </div>
      )}
      {kopplung && !gekoppelt && rest === 0 && <p className="leise">Der Code ist abgelaufen – hol dir einen neuen.</p>}
      {gekoppelt && (
        <p>
          <span className="abzeichen gut">
            <IkonText text="Gekoppelt ✓" />
          </span> Das Gerät ist jetzt mit dem Dorf verbunden.
        </p>
      )}
    </>
  );
  return (
    <>
      <EdgarEinrichten codeHolen={() => void codeHolen(true)} code={vonEdgar ? codeAnzeige : null} />
      <div className="karte" id="geraete">
        <h2 className="immer">Geräte</h2>
        <p className="leise">Kleine Geräte wie der Cardputer melden sich mit einem eigenen Schlüssel an und sehen nur ihre Geräte-Schnittstelle.</p>
        {fehler && <p className="fehler">{fehler}</p>}
        {!vonEdgar && codeAnzeige}
        {g.data && g.data.length > 0 && (
          <table className="tabelle">
            <thead>
              <tr>
                <th>Gerät</th>
                <th>Zuletzt gesehen</th>
                <th>IP</th>
                <th />
              </tr>
            </thead>
            <tbody>
              {g.data.map((x) => (
                <tr key={x.id}>
                  <td>{x.name}</td>
                  <td>{zeit(x.zuletzt)}</td>
                  <td>{x.ip}</td>
                  <td>
                    <button
                      className="gefahr"
                      onClick={() => {
                        if (!confirm(`„${x.name}“ sperren? Das Gerät muss danach neu gekoppelt werden.`)) return;
                        api(`/api/geraete/${encodeURIComponent(x.id)}`, { methode: 'DELETE' })
                          .then(neu)
                          .catch((e) => setFehler(fehlertext(e)));
                      }}
                    >
                      Sperren
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
        <button onClick={() => void codeHolen(false)}>Cardputer koppeln</button>
      </div>
    </>
  );
}

function geraetKurz(ua: string) {
  const sys = /iPhone|iPad|Android|Macintosh|Windows|Linux/.exec(ua)?.[0] ?? '';
  const br = /Edg|Firefox|Chrome|Safari|Tauri/.exec(ua)?.[0] ?? '';
  return [br === 'Edg' ? 'Edge' : br, sys === 'Macintosh' ? 'Mac' : sys].filter(Boolean).join(' auf ') || ua.slice(0, 40) || 'unbekannt';
}

function Zweitfaktor({ aktiv }: { aktiv: boolean }) {
  const qc = useQueryClient();
  const [passwort, setPasswort] = useState('');
  const [code, setCode] = useState('');
  const [einrichtung, setEinrichtung] = useState<{ geheimnis: string; qr: string } | null>(null);
  const [meldung, setMeldung] = useState('');

  const starten = async () => {
    try {
      const r = await api<{ geheimnis: string; uri: string }>('/api/totp/einrichten', { body: { passwort } });
      setEinrichtung({ geheimnis: r.geheimnis, qr: await QRCode.toDataURL(r.uri, { margin: 1, width: 220 }) });
      setPasswort('');
      setMeldung('');
    } catch (e) {
      setMeldung(fehlertext(e));
    }
  };
  const bestaetigen = async () => {
    try {
      await api('/api/totp/bestaetigen', { body: { code } });
      setEinrichtung(null);
      setCode('');
      setMeldung('Zweiter Faktor ist aktiv. Ab jetzt brauchst du beim Anmelden zusätzlich den Code.');
      await qc.invalidateQueries({ queryKey: ['ich'] });
    } catch (e) {
      setMeldung(fehlertext(e));
    }
  };
  const abschalten = async () => {
    try {
      await api('/api/totp/abschalten', { body: { passwort, code } });
      setPasswort('');
      setCode('');
      setMeldung('Zweiter Faktor abgeschaltet.');
      await qc.invalidateQueries({ queryKey: ['ich'] });
    } catch (e) {
      setMeldung(fehlertext(e));
    }
  };

  return (
    <div className="karte">
      <h2>Zweiter Faktor (TOTP) {aktiv ? <span className="abzeichen gut">aktiv</span> : <span className="abzeichen">aus</span>}</h2>
      {meldung && <p className="hinweis">{meldung}</p>}
      {!aktiv && !einrichtung && (
        <div className="formzeile">
          <input type="password" placeholder="Passwort zur Bestätigung" value={passwort} onChange={(e) => setPasswort(e.target.value)} />
          <button onClick={starten} disabled={!passwort}>
            Einrichten
          </button>
        </div>
      )}
      {einrichtung && (
        <div>
          <p>Scanne den Code mit einer Authenticator-App (z. B. Aegis, 2FAS, Google Authenticator) und gib den angezeigten Code ein.</p>
          <img src={einrichtung.qr} alt="QR-Code für die Authenticator-App" width={220} height={220} />
          <p className="leise">
            Oder von Hand: <code>{einrichtung.geheimnis}</code>
          </p>
          <div className="formzeile">
            <input inputMode="numeric" placeholder="6-stelliger Code" value={code} onChange={(e) => setCode(e.target.value)} />
            <button onClick={bestaetigen} disabled={code.length < 6}>
              Bestätigen
            </button>
          </div>
        </div>
      )}
      {aktiv && (
        <div className="formzeile">
          <input type="password" placeholder="Passwort" value={passwort} onChange={(e) => setPasswort(e.target.value)} />
          <input inputMode="numeric" placeholder="Code" value={code} onChange={(e) => setCode(e.target.value)} />
          <button onClick={abschalten} className="gefahr" disabled={!passwort || !code}>
            Abschalten
          </button>
        </div>
      )}
      <p className="leise">Handy verloren? Auf dem Server hilft <code>./dorf totp-aus</code>.</p>
    </div>
  );
}

function PasswortAendern() {
  const [alt, setAlt] = useState('');
  const [neu, setNeu] = useState('');
  const [neu2, setNeu2] = useState('');
  const [meldung, setMeldung] = useState('');
  return (
    <div className="karte">
      <h2>Passwort ändern</h2>
      <form
        className="formspalte"
        onSubmit={async (e) => {
          e.preventDefault();
          if (neu !== neu2) return setMeldung('Die neuen Passwörter stimmen nicht überein.');
          try {
            const r = await api<{ andereBeendet: number }>('/api/passwort', { body: { alt, neu } });
            setMeldung(`Passwort geändert. ${r.andereBeendet} andere Sitzung(en) beendet.`);
            setAlt('');
            setNeu('');
            setNeu2('');
          } catch (err) {
            setMeldung(fehlertext(err));
          }
        }}
      >
        <input type="password" autoComplete="current-password" placeholder="Aktuelles Passwort" value={alt} onChange={(e) => setAlt(e.target.value)} />
        <input type="password" autoComplete="new-password" placeholder="Neues Passwort (mind. 14 Zeichen)" value={neu} onChange={(e) => setNeu(e.target.value)} />
        <input type="password" autoComplete="new-password" placeholder="Neues Passwort wiederholen" value={neu2} onChange={(e) => setNeu2(e.target.value)} />
        <button type="submit" disabled={!alt || neu.length < 14}>
          Ändern
        </button>
      </form>
      {meldung && <p className="hinweis">{meldung}</p>}
    </div>
  );
}
