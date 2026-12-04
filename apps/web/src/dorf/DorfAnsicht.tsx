import { NeuesGebaeude } from '../komponenten/NeuesGebaeude';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { DEKO_ARTEN, DEKO_NAMEN, DORF_STILE, DORF_STIL_NAMEN, WETTER_TEXT, type DorfStilId, type DorfAntwort, type DorfFigur, type DorfLayout, type DorfStatus, type Gebaeude, type MorgenzeitungUebersicht, type SchreibtischAufgabe } from '@dorf/shared';
import { api, ApiFehler } from '../api';
import { linkKlick, navigieren, useOrt } from '../router';
import { GebaeudeInhalt, standardReiter } from '../seiten/Gebaeude';
import { DorfSzene, type KameraStand, type SzeneTreffer } from './szene';
import { BLUETE_TEXT, blueteVon } from './bluete';
import { BauSteuerung, type Auswahl, type Werkzeug } from './bauen';
import { GebaeudeKnoepfe } from './Knoepfe';
import { useLiveEreignis, useLiveText } from '../live';
import { DorfTicker } from './Ticker';
import { Neuigkeiten } from './Neuigkeiten';
import { Zeichen } from '../apple/werkzeug-symbole';
import { dorfStilSpeichern, useDorfStil } from '../aussehen';
import { stilAktivieren, stilVorgabe } from './stil';

const KAMERA_SCHLUESSEL = 'dorf-kamera';
const ZEITUNG_GELESEN = 'dorf-zeitung-gelesen';
// localStorage kann gesperrt sein (privater Modus, strenge Einstellungen) – dann eben ohne Merken
const speicherLesen = (k: string) => {
  try {
    return localStorage.getItem(k) ?? '';
  } catch {
    return '';
  }
};
const speicherSetzen = (k: string, v: string) => {
  try {
    localStorage.setItem(k, v);
  } catch {
    /* egal */
  }
};
const handy = () => window.matchMedia('(max-width: 760px), (pointer: coarse)').matches;
const reduziert = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;

function dauer(ab?: string) {
  if (!ab) return '–';
  const s = Math.max(0, Math.round((Date.now() - Date.parse(ab)) / 1000));
  if (s < 60) return `${s} s`;
  if (s < 3600) return `${Math.floor(s / 60)} min ${s % 60} s`;
  return `${Math.floor(s / 3600)} h ${Math.floor((s % 3600) / 60)} min`;
}
const zahl = (n: number) => n.toLocaleString('de-AT');
const STATUS_TEXT: Record<string, string> = { laeuft: 'arbeitet', wartend: 'wartet in der Schlange', wartet_freigabe: 'wartet auf deine Freigabe' };

export default function DorfAnsicht({ zurListe }: { zurListe: () => void }) {
  const qc = useQueryClient();
  const { suche } = useOrt();
  const gewaehlt = suche.get('g');
  const reiter = suche.get('reiter') ?? (gewaehlt ? standardReiter(gewaehlt) : '');
  const gebaeude = useQuery({ queryKey: ['gebaeude'], queryFn: () => api<Gebaeude[]>('/api/gebaeude') });
  const dorf = useQuery({ queryKey: ['dorf'], queryFn: () => api<DorfAntwort>('/api/dorf') });
  const status = useQuery({ queryKey: ['dorf-status'], queryFn: () => api<DorfStatus>('/api/dorf/status'), refetchInterval: 60_000 });

  // Morgenzeitung: roter Punkt am Zeitungs-Knopf, bis die neueste Ausgabe einmal geöffnet wurde (je Gerät)
  const zeitung = useQuery({ queryKey: ['morgenzeitung'], queryFn: () => api<MorgenzeitungUebersicht>('/api/morgenzeitung') });
  const [gelesen, setGelesen] = useState(() => speicherLesen(ZEITUNG_GELESEN));
  const neueste = zeitung.data?.aktuell?.pfad ?? '';
  useEffect(() => {
    if (gewaehlt === 'Rathaus' && reiter === 'morgenzeitung' && neueste && neueste !== gelesen) {
      speicherSetzen(ZEITUNG_GELESEN, neueste);
      setGelesen(neueste);
    }
  }, [gewaehlt, reiter, neueste, gelesen]);
  const zeitungNeu = !!neueste && neueste !== gelesen;

  const [wetterOffen, setWetterOffen] = useState(false);
  // Blüte des Dorfs (E112): Serverwert, in der Vorschau von ?bluete=/?fahne/?feuerwerk übersteuert
  const [blueteOffen, setBlueteOffen] = useState(false);
  const bluete = useMemo(() => blueteVon(status.data?.bluete), [status.data?.bluete]);
  const [agentenOffen, setAgentenOffen] = useState(false);
  // E270: Dorf-Stil – ?stil= (Ausprobieren/Tests) geht vor, sonst die Einstellung (Gerät vor Server)
  const [stilOffen, setStilOffen] = useState(false);
  const eingestellterStil = useDorfStil();
  const gewuenschterStil: DorfStilId = stilVorgabe() ?? eingestellterStil;
  /** der Stil, mit dem die Szene gerade gebaut ist (null = lädt noch) */
  const [stilBereit, setStilBereit] = useState<DorfStilId | null>(null);
  const [stilFehler, setStilFehler] = useState('');
  const buehne = useRef<HTMLDivElement>(null);
  const szene = useRef<DorfSzene | null>(null);
  const [figur, setFigur] = useState<string | null>(null); // laufId oder 'buergermeister'
  // Was die Agenten gerade tun (letztes Werkzeug je Lauf) – kommt live über den WebSocket
  const [gerade, setGerade] = useState<Record<string, string>>({});
  useLiveEreignis((e) => {
    if (e.typ === 'lauf.werkzeug') setGerade((g) => ({ ...g, [e.laufId]: `${WERKZEUG_TEXT[e.name] ?? e.name}${e.kurz ? `: ${e.kurz}` : ''}${e.erlaubt ? '' : ' (verweigert)'}` }));
    // E131: Tafel am Marktplatz und Fokus-Licht am Kirchturm folgen To-dos und Pomodoro sofort
    if (e.typ === 'kirchturm.geaendert' || (e.typ === 'todos.geaendert' && (!e.liste || e.liste === 'todo')) || (e.typ === 'vault.geaendert' && e.pfad.startsWith('Marktplatz/todos/')))
      void qc.invalidateQueries({ queryKey: ['dorf-status'] });
  });
  const [, tick] = useState(0);

  // ---- Bau-Modus ----
  const [bauen, setBauen] = useState(false);
  const [entwurf, setEntwurf] = useState<DorfLayout | null>(null);
  const entwurfRef = useRef<DorfLayout | null>(null);
  const versionRef = useRef(0);
  const [rueck, setRueck] = useState<DorfLayout[]>([]);
  const [werkzeug, setWerkzeugState] = useState<Werkzeug>({ art: 'auswahl' });
  const [auswahl, setAuswahl] = useState<Auswahl>(null);
  const [hinweis, setHinweis] = useState<string | null>(null);
  const [speichert, setSpeichert] = useState(false);
  const steuerung = useRef<BauSteuerung | null>(null);
  const speicherKette = useRef<Promise<void>>(Promise.resolve());

  const layout = entwurf ?? dorf.data?.layout ?? null;
  useEffect(() => {
    if (dorf.data && !entwurfRef.current) versionRef.current = dorf.data.version;
  }, [dorf.data]);

  // E270: Stil laden (eigener Programmteil je Stil), dann erst die Szene bauen. Im Bau-Modus bleibt der Stil stehen.
  useEffect(() => {
    if (bauen && stilBereit) return;
    let ab = false;
    void stilAktivieren(gewuenschterStil).then((s) => {
      if (!ab) setStilBereit(s.id);
    });
    return () => {
      ab = true;
    };
  }, [gewuenschterStil, bauen, stilBereit]);

  // Szene anlegen (einmal je Stil – beim Wechsel wird sie mit gemerkter Kamera neu gebaut)
  useEffect(() => {
    if (!buehne.current || !stilBereit) return;
    let kamera: KameraStand | null = null;
    try {
      kamera = JSON.parse(sessionStorage.getItem(KAMERA_SCHLUESSEL) ?? 'null');
    } catch {
      kamera = null;
    }
    const s = new DorfSzene(buehne.current, {
      reduziert: reduziert(),
      handy: handy(),
      kamera,
      onKlick: (t: SzeneTreffer) => klickRef.current(t),
    });
    szene.current = s;
    (window as unknown as { __dorf?: DorfSzene }).__dorf = s;
    return () => {
      sessionStorage.setItem(KAMERA_SCHLUESSEL, JSON.stringify(s.kameraStand()));
      s.entsorgen();
      szene.current = null;
    };
  }, [stilBereit]);

  // Angetipptes Gebäude (Spiel-Auswahl mit runden Knöpfen); ein offenes Menü (?g=) zählt auch als Auswahl
  const [angetippt, setAngetippt] = useState<string | null>(gewaehlt);
  useEffect(() => {
    if (gewaehlt) setAngetippt(gewaehlt);
  }, [gewaehlt]);
  useEffect(() => {
    szene.current?.waehlen(bauen ? null : angetippt);
  }, [angetippt, bauen, layout, stilBereit]);

  const klickRef = useRef<(t: SzeneTreffer) => void>(() => undefined);
  klickRef.current = (t) => {
    if (bauen) return;
    if (t.art === 'gebaeude') {
      setFigur(null);
      if (gewaehlt) navigieren('/');
      setAngetippt(t.id);
    } else if (t.art === 'figur' || t.art === 'buergermeister') {
      setAngetippt(null);
      if (gewaehlt) navigieren('/');
      setFigur(t.art === 'figur' ? t.laufId : 'buergermeister');
    } else {
      setFigur(null);
      setAngetippt(null);
    }
  };

  // Daten → Szene
  useEffect(() => {
    if (szene.current && layout && gebaeude.data) szene.current.setzen({ gebaeude: gebaeude.data, layout, status: status.data });
  }, [layout, gebaeude.data, status.data, stilBereit]);

  // Laufzeit in der Figurenkarte mitzählen
  useEffect(() => {
    if (!figur) return;
    const t = setInterval(() => tick((x) => x + 1), 1000);
    return () => clearInterval(t);
  }, [figur]);

  // ---- Bau-Modus: Speichern mit Versionsprüfung ----
  const speichern = useCallback(
    (l: DorfLayout) => {
      speicherKette.current = speicherKette.current.then(async () => {
        setSpeichert(true);
        try {
          const r = await api<DorfAntwort>('/api/dorf/layout', { methode: 'PUT', body: { basisVersion: versionRef.current, layout: l } });
          versionRef.current = r.version;
          qc.setQueryData(['dorf'], r);
        } catch (e) {
          if (e instanceof ApiFehler && e.status === 409) {
            const d = e.daten as unknown as DorfAntwort;
            versionRef.current = d.version;
            entwurfRef.current = d.layout;
            setEntwurf(d.layout);
            setRueck([]);
            qc.setQueryData(['dorf'], d);
            setHinweis('Auf einem anderen Gerät wurde gleichzeitig gebaut – ich habe den neuen Stand geladen.');
          } else {
            setHinweis(e instanceof Error ? e.message : 'Speichern fehlgeschlagen.');
            void qc.invalidateQueries({ queryKey: ['dorf'] });
          }
        } finally {
          setSpeichert(false);
        }
      });
    },
    [qc],
  );

  const gespeichertRef = useRef<DorfLayout | null>(null);
  const aendern = useCallback(
    (l: DorfLayout, vorlaeufig?: boolean) => {
      entwurfRef.current = l;
      setEntwurf(l);
      if (vorlaeufig) return;
      const vorher = gespeichertRef.current;
      if (vorher) setRueck((r) => [...r.slice(-49), vorher]);
      gespeichertRef.current = l;
      speichern(l);
    },
    [speichern],
  );

  // Von anderen Geräten geänderter Stand während des Bauens: übernehmen, wenn wir nicht gerade speichern
  useEffect(() => {
    if (!bauen || !dorf.data || speichert) return;
    if (dorf.data.version > versionRef.current) {
      versionRef.current = dorf.data.version;
      entwurfRef.current = dorf.data.layout;
      gespeichertRef.current = dorf.data.layout;
      setEntwurf(dorf.data.layout);
    }
  }, [dorf.data, bauen, speichert]);

  const bauModus = (an: boolean) => {
    const s = szene.current;
    if (!s) return;
    if (an && dorf.data) {
      setFigur(null);
      if (gewaehlt) navigieren('/', true);
      versionRef.current = dorf.data.version;
      entwurfRef.current = dorf.data.layout;
      gespeichertRef.current = dorf.data.layout;
      setEntwurf(dorf.data.layout);
      setRueck([]);
      const st = new BauSteuerung(s, {
        layout: () => entwurfRef.current!,
        aendern,
        auswahlGeaendert: setAuswahl,
        hinweis: setHinweis,
      });
      steuerung.current = st;
      s.bau = st;
      s.rasterZeigen(true);
      setWerkzeugState({ art: 'auswahl' });
    } else {
      s.bau = null;
      s.rasterZeigen(false);
      s.markieren([], null);
      steuerung.current = null;
      setAuswahl(null);
      void speicherKette.current.then(() => {
        entwurfRef.current = null;
        setEntwurf(null);
      });
    }
    setBauen(an);
    setHinweis(null);
  };

  const werkzeugWaehlen = (w: Werkzeug) => {
    steuerung.current?.setzeWerkzeug(w);
    setWerkzeugState(w);
    if (w.art === 'platzieren') setHinweis('Tippe auf die linke obere Ecke des neuen Grundstücks (4 × 4 Felder).');
    else setHinweis(null);
  };

  const rueckgaengig = () => {
    const vorher = rueck[rueck.length - 1];
    if (!vorher) return;
    setRueck((r) => r.slice(0, -1));
    entwurfRef.current = vorher;
    gespeichertRef.current = vorher;
    setEntwurf(vorher);
    steuerung.current?.waehlen(null);
    speichern(vorher);
  };

  // ---- Anzeige ----
  const gName = (id: string) => gebaeude.data?.find((g) => g.id === id)?.name ?? id;
  const gNameStabil = useCallback((id: string) => gebaeude.data?.find((g) => g.id === id)?.name ?? id, [gebaeude.data]);
  const figurDaten: DorfFigur | null =
    figur === 'buergermeister'
      ? (status.data?.figuren.find((f) => f.buergermeister && f.status === 'laeuft') ?? status.data?.figuren.find((f) => f.buergermeister) ?? null)
      : (status.data?.figuren.find((f) => f.laufId === figur) ?? null);
  const lager = layout?.lager.filter((id) => gebaeude.data?.some((g) => g.id === id)) ?? [];
  const fehler = dorf.error ?? gebaeude.error;

  const abbrechen = async (f: DorfFigur) => {
    if (!confirm(`Lauf „${f.titel}“ wirklich abbrechen?`)) return;
    try {
      await api(`/api/laeufe/${encodeURIComponent(f.laufId)}/abbrechen`, { methode: 'POST' });
      void qc.invalidateQueries({ queryKey: ['dorf-status'] });
    } catch (e) {
      setHinweis(e instanceof Error ? e.message : 'Abbrechen fehlgeschlagen.');
    }
  };

  const panelOffen = !!gewaehlt && !bauen;
  const feiern = useCallback((id: string) => szene.current?.feiern(id), []);
  useEffect(() => szene.current?.drosseln(panelOffen), [panelOffen, stilBereit]);
  const knopf = useMemo(
    () => (titel: string, inhalt: React.ReactNode, f: () => void, extra = '') => (
      <button className={`dorf-knopf ${extra}`} onClick={f} title={titel} aria-label={titel}>
        {inhalt}
      </button>
    ),
    [],
  );

  return (
    <div className="dorf-buehne" data-bauen={bauen ? 'ja' : 'nein'}>
      <div ref={buehne} className="dorf-leinwand" data-testid="dorf-leinwand" />
      {(dorf.isPending || gebaeude.isPending) && <div className="dorf-laden">Das Dorf wird aufgebaut …</div>}
      {fehler && <div className="dorf-laden fehler">{fehler.message}</div>}

      {!bauen && (
        <DorfTicker
          status={status.data}
          name={gNameStabil}
          feiern={feiern}
          zeigen={(z) => {
            if (!z || !szene.current) return;
            if (z.art === 'figur') szene.current.blickAufFigur(z.id, 16);
            else {
              const p = layout?.gebaeude[z.id];
              if (p) szene.current.blickAuf(p.x + 2, p.z + 2, 22);
              setAngetippt(z.id);
            }
          }}
        />
      )}
      <div className="dorf-werkzeuge oben-rechts">
        {!bauen && (
          <button
            className="dorf-wetter dorf-stilknopf"
            onClick={() => {
              setStilOffen((x) => !x);
              setWetterOffen(false);
              setAgentenOffen(false);
              setBlueteOffen(false);
            }}
            aria-expanded={stilOffen}
            aria-label={`Dorf-Stil: ${DORF_STIL_NAMEN[stilBereit ?? gewuenschterStil].name}`}
            title="Dorf-Stil wählen"
          >
            <Zeichen e="🎭" />
          </button>
        )}
        {!bauen && status.data?.wetter && (
          <button
            className="dorf-wetter"
            onClick={() => {
              setWetterOffen((x) => !x);
              setAgentenOffen(false);
              setBlueteOffen(false);
              setStilOffen(false);
            }} aria-expanded={wetterOffen} aria-label={`Wetter in ${status.data.wetter.ort ?? 'Konstanz'}: ${WETTER_TEXT[status.data.wetter.art].text}, ${Math.round(status.data.wetter.temperatur)} Grad`}>
            <Zeichen e={WETTER_TEXT[status.data.wetter.art].symbol} /> {Math.round(status.data.wetter.temperatur)}°
          </button>
        )}
        {!bauen && bluete && (
          <button
            className="dorf-wetter dorf-bluete"
            data-stufe={bluete.stufe}
            onClick={() => {
              setBlueteOffen((x) => !x);
              setWetterOffen(false);
              setAgentenOffen(false);
            }}
            aria-expanded={blueteOffen}
            aria-label={`Blüte des Dorfs: ${BLUETE_TEXT[bluete.stufe].titel}`}>
            <span aria-hidden>{BLUETE_TEXT[bluete.stufe].symbol}</span>
            <span className="bluete-text">{BLUETE_TEXT[bluete.stufe].kurz}</span>
            {bluete.fahne && <span aria-hidden>🚩</span>}
          </button>
        )}
        {!bauen && knopf('Heute – dein Tag', <Zeichen e="📋" />, () => navigieren('/heute'))}
        {!bauen &&
          knopf(
            zeitungNeu ? 'Morgenzeitung (neue Ausgabe)' : 'Morgenzeitung',
            <>
              <Zeichen e="📰" />
              {zeitungNeu && <span className="dorf-punkt" aria-hidden="true" />}
            </>,
            () => navigieren('/?g=Rathaus&reiter=morgenzeitung'),
          )}
        {!bauen &&
          knopf(
            'Agenten',
            <>
              <span aria-hidden>
                <Zeichen e="🤖" />
              </span>
              <span className="knopf-text"> Agenten</span>
              {(status.data?.figuren.length ?? 0) > 0 && <span className="dorf-zahl">{status.data!.figuren.length}</span>}
            </>,
            () => {
              setAgentenOffen((x) => !x);
              setWetterOffen(false);
              setBlueteOffen(false);
            },
            'text',
          )}
        {!bauen &&
          knopf(
            'Als Liste anzeigen',
            <>
              <span aria-hidden>
                <Zeichen e="☰" />
              </span>
              <span className="knopf-text"> Liste</span>
            </>,
            zurListe,
            'text',
          )}
        {knopf(
          bauen ? 'Bau-Modus beenden' : 'Bauen',
          bauen ? (
            <>
              <Zeichen e="✓" /> Fertig
            </>
          ) : (
            <>
              <span aria-hidden>
                <Zeichen e="🔨" />
              </span>
              <span className="knopf-text"> Bauen</span>
            </>
          ),
          () => bauModus(!bauen),
          `text ${bauen ? 'haupt' : ''}`,
        )}
      </div>
      {agentenOffen && !bauen && (
        <AgentenKarte
          status={status.data}
          gerade={gerade}
          name={gName}
          schliessen={() => setAgentenOffen(false)}
          zeigen={(f) => {
            setAgentenOffen(false);
            if (f.buergermeister) {
              szene.current?.blickAufFigur('buergermeister', 14);
              setFigur('buergermeister');
            } else {
              szene.current?.blickAufFigur(f.laufId, 14);
              setFigur(f.laufId);
            }
          }}
        />
      )}
      {wetterOffen && status.data?.wetter && !bauen && (
        <div className="dorf-wetterkarte" role="dialog" aria-label={`Wetter in ${status.data.wetter.ort ?? 'Konstanz'}`}>
          <strong>
            {WETTER_TEXT[status.data.wetter.tag.art].symbol} {status.data.wetter.ort ?? 'Konstanz'} heute: {WETTER_TEXT[status.data.wetter.tag.art].text}
          </strong>
          <span>
            {status.data.wetter.tag.min}–{status.data.wetter.tag.max} °C{status.data.wetter.tag.regen != null ? ` · Regen ${status.data.wetter.tag.regen} %` : ''}
          </span>
          <span className="leise">
            Jetzt {String(status.data.wetter.temperatur).replace('.', ',')} °C, {WETTER_TEXT[status.data.wetter.art].text}
            {status.data.wetter.tag.regen != null && status.data.wetter.tag.regen >= 60 ? ' – Schirm mitnehmen!' : ''}
          </span>
        </div>
      )}
      {stilOffen && !bauen && (
        <div className="dorf-wetterkarte dorf-stilkarte" role="dialog" aria-label="Dorf-Stil">
          <strong>🎭 Dorf-Stil</strong>
          <span className="leise">Nur das Aussehen – alles funktioniert wie gewohnt.</span>
          <ul className="dorf-stilliste">
            {DORF_STILE.map((id) => (
              <li key={id}>
                <button
                  type="button"
                  aria-pressed={gewuenschterStil === id}
                  title={DORF_STIL_NAMEN[id].kurz}
                  onClick={() => {
                    setStilFehler('');
                    // ?stil= würde die Wahl übersteuern – beim Wählen aus der Adresse nehmen
                    if (stilVorgabe()) {
                      const u = new URL(location.href);
                      u.searchParams.delete('stil');
                      history.replaceState(history.state, '', u);
                    }
                    void dorfStilSpeichern(qc, id).catch((e: unknown) => setStilFehler(e instanceof ApiFehler ? e.message : String(e)));
                    setStilOffen(false);
                  }}
                >
                  <span aria-hidden="true">{DORF_STIL_NAMEN[id].symbol}</span> {DORF_STIL_NAMEN[id].name}
                </button>
              </li>
            ))}
          </ul>
        </div>
      )}
      {stilFehler && (
        <p className="dorf-hinweis" role="alert">
          ⚠️ Stil nicht gespeichert: {stilFehler}
        </p>
      )}
      {blueteOffen && bluete && !bauen && (
        <div className="dorf-wetterkarte dorf-bluetekarte" role="dialog" aria-label="Blüte des Dorfs">
          <strong>
            {BLUETE_TEXT[bluete.stufe].symbol} {BLUETE_TEXT[bluete.stufe].titel}
          </strong>
          <span className="bluete-balken" role="img" aria-label={`${Math.round(bluete.wert * 100)} von 100`}>
            <span style={{ width: `${Math.round(Math.min(1, Math.max(0, bluete.wert)) * 100)}%` }} />
          </span>
          <span>{BLUETE_TEXT[bluete.stufe].satz}</span>
          {bluete.gruende.length > 0 && (
            <ul className="bluete-gruende" aria-label="Gründe">
              {bluete.gruende.map((g) => (
                <li key={g}>{g}</li>
              ))}
            </ul>
          )}
          {bluete.fahne && <span>🚩 Alle Wochenziele erreicht – die Fahne weht am Rathaus.</span>}
          {bluete.feuerwerk && <span>🎆 Heute schon fünf oder mehr erledigt – Feuerwerk!</span>}
          <span className="leise">Aus den letzten 7 Tagen: aktive Tage, Gewohnheiten, Fokus, Erledigtes.</span>
        </div>
      )}
      {!bauen && !panelOffen && <Neuigkeiten />}
      <div className="dorf-werkzeuge unten-rechts">
        {knopf('Nach links drehen', <Zeichen e="⟲" />, () => szene.current?.drehen(-1))}
        {knopf('Nach rechts drehen', <Zeichen e="⟳" />, () => szene.current?.drehen(1))}
        {knopf('Hineinzoomen', <Zeichen e="+" />, () => szene.current?.zoomen(0.8), 'nur-desktop')}
        {knopf('Herauszoomen', <Zeichen e="−" />, () => szene.current?.zoomen(1.25), 'nur-desktop')}
        {knopf('Zum Rathaus', <Zeichen e="⌂" />, () => szene.current?.zentrieren())}
      </div>

      {figurDaten || figur === 'buergermeister' ? (
        <div className="dorf-karte figur-karte" role="dialog" aria-label="Figur">
          <button className="schliessen" onClick={() => setFigur(null)} aria-label="Schließen">
            <Zeichen e="×" />
          </button>
          {figur === 'buergermeister' && (
            <h3>
              <Zeichen e="🎩" /> Bürgermeister
            </h3>
          )}
          {figurDaten ? (
            <>
              {figur !== 'buergermeister' && (
                <h3>
                  <span className={`figur-motor ${figurDaten.motor === 'api' ? 'api' : 'abo'}`}>
                    <Zeichen e={figurDaten.motor === 'api' ? '🔵' : '🟠'} />
                  </span>{' '}
                  {figurDaten.ausloeser === 'buergermeister' ? 'Helfer des Bürgermeisters' : 'Agent'} in {gName(figurDaten.gebaeude)}
                </h3>
              )}
              <p className="figur-titel">{figurDaten.titel}</p>
              <p className="figur-auftrag">{figurDaten.auftrag}</p>
              <GeradeZeile laufId={figurDaten.laufId} gerade={gerade[figurDaten.laufId]} />
              <dl>
                <dt>Status</dt>
                <dd>{STATUS_TEXT[figurDaten.status] ?? figurDaten.status}</dd>
                <dt>Motor</dt>
                <dd>{figurDaten.motor}</dd>
                <dt>Modell</dt>
                <dd>
                  {figurDaten.modell} <span className="leise">({figurDaten.stufe})</span>
                </dd>
                <dt>Token</dt>
                <dd>{zahl(figurDaten.token)}</dd>
                <dt>Laufzeit</dt>
                <dd>{dauer(figurDaten.start ?? figurDaten.erstellt)}</dd>
              </dl>
              <div className="zeile">
                <a className="knopf" href={`/chats/${encodeURIComponent(figurDaten.chatId)}`} onClick={linkKlick}>
                  Zum Chat
                </a>
                <button className="gefahr" onClick={() => void abbrechen(figurDaten)}>
                  Abbrechen
                </button>
              </div>
            </>
          ) : (
            <BuergermeisterRuht />
          )}
        </div>
      ) : figur ? (
        <div className="dorf-karte figur-karte">
          <button className="schliessen" onClick={() => setFigur(null)} aria-label="Schließen">
            <Zeichen e="×" />
          </button>
          <p>Dieser Agent ist gerade fertig geworden.</p>
        </div>
      ) : null}

      {!panelOffen && !bauen && angetippt && gebaeude.data?.find((g) => g.id === angetippt) && layout?.gebaeude[angetippt] && (
        <GebaeudeKnoepfe
          g={gebaeude.data.find((g) => g.id === angetippt)!}
          status={status.data?.gebaeude[angetippt]}
          freigaben={status.data?.gebaeude[angetippt]?.freigaben ?? 0}
          figuren={status.data?.figuren.filter((f) => f.gebaeude === angetippt).length ?? 0}
          oeffnen={(k) => navigieren(`/?g=${encodeURIComponent(angetippt)}&reiter=${k}`)}
          bauen={() => {
            const id = angetippt;
            bauModus(true);
            setTimeout(() => steuerung.current?.waehlen({ art: 'gebaeude', id }), 0);
          }}
          schliessen={() => setAngetippt(null)}
        />
      )}
      {panelOffen && (
        <aside className="dorf-panel" aria-label={`Gebäude ${gName(gewaehlt)}`}>
          <div className="dorf-panel-kopf">
            <a className="knopf klein" href={`/gebaeude/${encodeURIComponent(gewaehlt)}${reiter ? `?reiter=${reiter}` : ''}`} onClick={linkKlick}>
              Ganze Seite <Zeichen e="↗" />
            </a>
            <button className="schliessen" onClick={() => navigieren('/')} aria-label="Menü schließen">
              <Zeichen e="×" />
            </button>
          </div>
          <div className="dorf-panel-inhalt">
            <GebaeudeInhalt id={gewaehlt} reiter={reiter} kompakt reiterWaehlen={(k) => navigieren(`/?g=${encodeURIComponent(gewaehlt)}&reiter=${k}`, true)} />
          </div>
        </aside>
      )}

      {bauen && (
        <div className="bau-leiste" role="toolbar" aria-label="Bau-Werkzeuge">
          <div className="bau-gruppe">
            {(
              [
                [{ art: 'auswahl' }, '👆', 'Auswählen'],
                [{ art: 'strasse' }, '🛣️', 'Straße'],
                [{ art: 'wasser' }, '💧', 'Wasser'],
                [{ art: 'abreissen' }, '🧹', 'Abreißen'],
              ] as [Werkzeug, string, string][]
            ).map(([w, z, t]) => (
              <button key={w.art} className={werkzeug.art === w.art ? 'aktiv' : ''} onClick={() => werkzeugWaehlen(w)}>
                <Zeichen e={z} /> {t}
              </button>
            ))}
          </div>
          <div className="bau-gruppe deko-reihe" role="group" aria-label="Deko setzen">
            {DEKO_ARTEN.map((d) => (
              <button
                key={d}
                className={`deko-knopf ${werkzeug.art === 'deko' && werkzeug.deko === d ? 'aktiv' : ''}`}
                onClick={() => werkzeugWaehlen({ art: 'deko', deko: d })}
                title={DEKO_NAMEN[d]}
                aria-label={DEKO_NAMEN[d]}
              >
                <span aria-hidden>{DEKO_SYMBOL[d]}</span>
              </button>
            ))}
          </div>
          {auswahl && (
            <div className="bau-gruppe">
              <span className="bau-auswahl">{auswahl.art === 'gebaeude' ? gName(auswahl.id) : DEKO_NAMEN[layout?.deko[auswahl.index]?.art ?? 'baum']}</span>
              <button onClick={() => steuerung.current?.drehen()}>
                <Zeichen e="⟳" /> Drehen
              </button>
              <button onClick={() => steuerung.current?.entfernen()}>
                {auswahl.art === 'gebaeude' ? (
                  <>
                    <Zeichen e="📦" /> Ins Lager
                  </>
                ) : (
                  <>
                    <Zeichen e="🗑️" /> Entfernen
                  </>
                )}
              </button>
            </div>
          )}
          {lager.length > 0 && (
            <div className="bau-gruppe">
              <span className="leise">Lager:</span>
              {lager.map((id) => (
                <button key={id} className={werkzeug.art === 'platzieren' && werkzeug.id === id ? 'aktiv' : ''} onClick={() => werkzeugWaehlen({ art: 'platzieren', id })}>
                  <Zeichen e="📦" /> {gName(id)}
                </button>
              ))}
            </div>
          )}
          <div className="bau-gruppe">
            <NeuesGebaeude fertig={(id) => setHinweis(`„${gName(id)}“ steht – zieh es an seinen Platz.`)} />
          </div>
          <div className="bau-gruppe">
            <button onClick={rueckgaengig} disabled={!rueck.length}>
              <Zeichen e="↶" /> Rückgängig
            </button>
            <span className="leise bau-stand">{speichert ? 'speichert …' : 'gespeichert'}</span>
          </div>
          {hinweis && (
            <p className="bau-hinweis" role="status">
              {hinweis}
            </p>
          )}
          {!hinweis && werkzeug.art === 'auswahl' && !auswahl && <p className="bau-hinweis leise">Gebäude oder Deko antippen und ziehen zum Verschieben. Straßen und Wasser malst du mit gedrückter Maus bzw. dem Finger.</p>}
        </div>
      )}
      {!bauen && hinweis && (
        <p className="dorf-hinweis" role="status" onClick={() => setHinweis(null)}>
          {hinweis}
        </p>
      )}
    </div>
  );
}

const DEKO_SYMBOL: Record<(typeof DEKO_ARTEN)[number], string> = {
  haeuschen: '🏡',
  baum: '🌳',
  tanne: '🌲',
  busch: '🌿',
  blumen: '🌷',
  laterne: '🏮',
  bank: '🪑',
  brunnen: '⛲',
  felsen: '🪨',
  hecke: '🟩',
  schuppen: '🛖',
  zaun: '🪜',
  mauer: '🧱',
  briefkasten: '📫',
  kuebel: '🪴',
  holzstapel: '🪵',
  wegweiser: '🪧',
  bienenstock: '🐝',
  teich: '🪷',
  pilze: '🍄',
  heuballen: '🌾',
};

const WERKZEUG_TEXT: Record<string, string> = {
  vault_lesen: '📖 liest',
  vault_liste: '📂 schaut nach',
  vault_suchen: '🔎 sucht',
  vault_schreiben: '✍️ schreibt',
  freigabe_beantragen: '✉️ bittet um Freigabe',
  helfer_starten: '🧭 schickt einen Helfer los',
  plan_vorlegen: '📋 legt einen Plan vor',
  aktionen_liste: '📋 schaut sich die Aktionen an',
  rechenraum_befehl: '🧮 rechnet',
  rechenraum_schreiben: '🧮 schreibt im Rechenraum',
  rechenraum_ablegen: '📄 legt ein PDF ab',
  rechenraum_seite_ansehen: '👀 prüft eine Seite',
  rechenraum_vault_kopieren: '🧮 holt eine Datei',
  post_lesen: '📬 liest eine Mail',
  post_entwurf: '📝 entwirft eine Antwort',
  post_suchen: '📬 sucht in der Post',
  post_entwurf_neu: '📝 entwirft eine Mail',
  post_entwurf_aendern: '📝 überarbeitet den Entwurf',
  kalender_lesen: '📅 schaut in den Kalender',
  termin_anlegen: '📅 trägt einen Termin ein',
  termin_aendern: '📅 verschiebt einen Termin',
  termin_loeschen: '📅 löscht einen Termin',
  freie_zeiten: '📅 sucht freie Zeit',
  kontakt_suchen: '📇 sucht eine Adresse',
  kontakt_merken: '📇 merkt sich eine Adresse',
  rueckfrage: '❓ fragt dich etwas',
  vault_aendern: '✍️ ändert eine Datei',
  vault_verschieben: '📂 sortiert',
  aktion_anlegen: '🧩 legt einen Skill an',
  // E199
  pdf_bearbeiten: '📄 bearbeitet ein PDF',
  diagramm_zeichnen: '📊 zeichnet ein Diagramm',
  daten_abfragen: '📈 wertet Daten aus',
  qr_code: '🔳 macht einen QR-Code',
  karten_anki: '🃏 packt Karten für Anki',
  literatur_suchen: '📚 sucht Literatur',
  doi_bibtex: '📚 holt eine Quelle',
  verbindung_suchen: '🚆 sucht einen Zug',
  wetter_vorhersage: '🌦️ schaut aufs Wetter',
  feiertage: '📅 zählt Feiertage',
  umrechnen: '🧮 rechnet um',
  post_anhang_lesen: '📎 öffnet einen Anhang',
  WebSearch: '🌍 sucht im Web',
  WebFetch: '🌍 liest eine Webseite',
  web_search: '🌍 sucht im Web',
  web_fetch: '🌍 liest eine Webseite',
  moodle_oeffnen: '🌐 öffnet Moodle',
  moodle_klicken: '🌐 klickt in Moodle',
  moodle_seite: '🌐 liest in Moodle',
  moodle_zurueck: '🌐 geht zurück',
  moodle_bild: '🌐 schaut genau hin',
  moodle_herunterladen: '⬇️ lädt herunter',
};

/** „Gerade:“ – letztes Werkzeug und die letzten Worte der laufenden Antwort */
function GeradeZeile({ laufId, gerade }: { laufId: string; gerade?: string }) {
  const text = useLiveText(laufId);
  const ende = text.trim().split(/\s+/).slice(-18).join(' ');
  if (!gerade && !ende) return null;
  return (
    <div className="figur-gerade">
      {gerade && <p>Gerade: {gerade}</p>}
      {ende && <p className="leise">… {ende}</p>}
    </div>
  );
}

const uhrzeit = new Intl.DateTimeFormat('de-AT', { timeZone: 'Europe/Vienna', hour: '2-digit', minute: '2-digit' });

/** Karte des ruhenden Bürgermeisters: wann er zuletzt wach war, was dabei herauskam, wann er wieder aufwacht */
function BuergermeisterRuht() {
  const auf = useQuery({
    queryKey: ['aufwachen'],
    queryFn: () => api<{ naechste: string | null; anlaesse: string[]; verbrauchHeute: number; tagesbudget: number; eigeneAufgaben: boolean }>('/api/aufwachen'),
  });
  const tisch = useQuery({ queryKey: ['schreibtisch'], queryFn: () => api<SchreibtischAufgabe[]>('/api/schreibtisch') });
  const letzte = tisch.data?.find((a) => a.quelle === 'aufwachen');
  return (
    <>
      <p>Ruht gerade. Er ist rund um die Uhr im Dienst: zu zufälligen Zeiten (alle 3–7 Stunden) wacht er auf, schaut nach Neuem und geht seine Runde durchs Dorf.</p>
      <dl>
        {letzte && (
          <>
            <dt>Zuletzt wach</dt>
            <dd>
              {uhrzeit.format(new Date(letzte.erstellt))} – {letzte.titel}
            </dd>
          </>
        )}
        {auf.data?.naechste && (
          <>
            <dt>Nächste Runde</dt>
            <dd>{uhrzeit.format(new Date(auf.data.naechste))}</dd>
          </>
        )}
        {auf.data && (
          <>
            <dt>Budget heute</dt>
            <dd>
              {auf.data.verbrauchHeute.toLocaleString('de-AT', { style: 'currency', currency: 'USD' })} von{' '}
              {auf.data.tagesbudget.toLocaleString('de-AT', { style: 'currency', currency: 'USD' })}
            </dd>
          </>
        )}
      </dl>
      <div className="zeile">
        {letzte?.chatId && (
          <a className="knopf" href={`/chats/${encodeURIComponent(letzte.chatId)}`} onClick={linkKlick}>
            Letzte Runde
          </a>
        )}
        <a className="knopf" href="/?g=Rathaus&reiter=schreibtisch" onClick={linkKlick}>
          Zum Schreibtisch
        </a>
      </div>
    </>
  );
}

const ENDE_SYMBOL = { fertig: '✅', fehler: '❌', abgebrochen: '⏹️' } as const;

/** Übersicht aller laufenden Agenten (Knopf „Agenten“ oben): was sie tun, wie lange schon; Zeigen springt zur Figur */
function AgentenKarte({
  status,
  gerade,
  name,
  zeigen,
  schliessen,
}: {
  status?: DorfStatus;
  gerade: Record<string, string>;
  name: (id: string) => string;
  zeigen: (f: DorfFigur) => void;
  schliessen: () => void;
}) {
  const figuren = status?.figuren ?? [];
  const zuletzt = status?.zuletzt ?? [];
  return (
    <div className="dorf-karte dorf-agentenkarte" role="dialog" aria-label="Laufende Agenten">
      <button className="schliessen" onClick={schliessen} aria-label="Schließen">
        <Zeichen e="×" />
      </button>
      <h3>
        <Zeichen e="🤖" /> Agenten {figuren.length > 0 && <span className="leise">({figuren.length})</span>}</h3>
      {figuren.length === 0 ? (
        <p className="leise">Gerade arbeitet niemand.</p>
      ) : (
        <ul className="agenten-liste">
          {figuren.map((f) => (
            <li key={f.laufId}>
              <div className="agent-kopf">
                <span aria-hidden className={`figur-motor ${f.buergermeister || f.ausloeser === 'buergermeister' ? '' : f.motor === 'api' ? 'api' : 'abo'}`}>
                  <Zeichen e={f.buergermeister ? '🎩' : f.ausloeser === 'buergermeister' ? '🧭' : f.motor === 'api' ? '🔵' : '🟠'} />
                </span>
                <strong>{f.buergermeister ? 'Bürgermeister' : f.ausloeser === 'buergermeister' ? `Helfer · ${name(f.gebaeude)}` : name(f.gebaeude)}</strong>
                <span className="leise">
                  {STATUS_TEXT[f.status] ?? f.status} · {dauer(f.start ?? f.erstellt)}
                </span>
              </div>
              <p className="agent-titel">{f.titel}</p>
              {gerade[f.laufId] && <p className="leise">Gerade: {gerade[f.laufId]}</p>}
              <div className="zeile">
                <button onClick={() => zeigen(f)}>Zeigen</button>
                <a className="knopf" href={`/chats/${encodeURIComponent(f.chatId)}`} onClick={linkKlick}>
                  Chat
                </a>
              </div>
            </li>
          ))}
        </ul>
      )}
      {zuletzt.length > 0 && (
        <>
          <h4>Zuletzt fertig</h4>
          <ul className="agenten-zuletzt">
            {zuletzt.slice(0, 5).map((e) => (
              <li key={e.laufId}>
                <Zeichen e={ENDE_SYMBOL[e.status]} /> {e.buergermeister ? 'Bürgermeister' : name(e.gebaeude)}: {e.titel}{' '}
                <span className="leise">{uhrzeit.format(new Date(e.ende))}</span>
              </li>
            ))}
          </ul>
        </>
      )}
    </div>
  );
}
