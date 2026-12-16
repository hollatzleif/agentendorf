import { lazy, Suspense, useEffect, useState } from 'react';
import { schnellDunkelUmschalten, useAussehen } from './aussehen';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import type { FreigabeInfo, Ich, Konflikt, WartetAuf } from '@dorf/shared';
import { api } from './api';
import { linkKlick, mittelklickAbfangen, navigieren, useOrt } from './router';
import { gemountet, TabKontext, useTabs } from './tabs/tabs';
import { TabKnopf, TabLeiste } from './tabs/TabLeiste';
import { useLiveVerbindung, useLiveZustand } from './live';
import { Anmelden } from './seiten/Anmelden';
import { Dorfplatz } from './seiten/Dorfplatz';
import { Schnelleingabe } from './programm/Schnelleingabe';
import { ProgrammMeldungen } from './programm/Meldungen';
import { KirchturmGlocke } from './programm/KirchturmGlocke';
import { Befehlspalette } from './komponenten/Befehlspalette';
import { Eingang } from './komponenten/Eingang';
import { nutzungZaehlen, seitenSchluessel } from './nutzung';
import { OfflineSchlange } from './komponenten/OfflineSchlange';
import { SeitenFehler } from './komponenten/SeitenFehler';
import { Waechter } from './befehle/Waechter';
import { useDesign } from './apple/design';
import { AppleSchale } from './apple/Schale';
import { LetzteChats } from './komponenten/LetzteChats';
import { BibliothekarWirt } from './reader/BibliothekarWirt';
import { Toast } from './komponenten/Toast';
import { AblageKnopf } from './ablage/Ablage';
import { EdgeKnopf } from './komponenten/EdgeKnopf';
import { edgeKanalHoeren } from './edge/fenster';

// Seiten erst laden, wenn man sie öffnet – der Start (Dorf) bleibt klein
const GebaeudeSeite = lazy(() => import('./seiten/Gebaeude').then((m) => ({ default: m.GebaeudeSeite })));
const Bibliothek = lazy(() => import('./seiten/Bibliothek').then((m) => ({ default: m.Bibliothek })));
const Heute = lazy(() => import('./seiten/Heute').then((m) => ({ default: m.Heute })));
const WartetSeite = lazy(() => import('./seiten/Wartet').then((m) => ({ default: m.WartetSeite })));
const Einstellungen = lazy(() => import('./seiten/Einstellungen').then((m) => ({ default: m.Einstellungen })));
const ChatSeite = lazy(() => import('./seiten/Chat').then((m) => ({ default: m.ChatSeite })));
const Anleitung = lazy(() => import('./seiten/Anleitung').then((m) => ({ default: m.Anleitung })));
const WochePlanen = lazy(() => import('./seiten/WochePlanen').then((m) => ({ default: m.WochePlanen })));
const TagAbschliessen = lazy(() => import('./seiten/TagAbschliessen').then((m) => ({ default: m.TagAbschliessen })));
// E197: Editor im Codehaus – Monaco und xterm werden nur hier geladen
const CodeEditorSeite = lazy(() => import('./codeeditor/CodeEditor'));
// E205: das echte VS Code des Codehauses, eingebettet (eigener Ursprung) + Erweiterungen
const VsCodeSeite = lazy(() => import('./seiten/VsCodeSeite'));
// E198: der Bildeditor (und sein Stylesheet) wird nur auf dieser Seite geladen
// E239: Muster-Kielwasser (/hafen/muster) – vor der Bot-Route, „muster“ ist keine Bot-Id
const MusterKielwasserSeite = lazy(() => import('./hafen/MusterKielwasser').then((m) => ({ default: m.MusterKielwasserSeite })));
const KielwasserSeite = lazy(() => import('./hafen/Terminal').then((m) => ({ default: m.KielwasserSeite })));
const PaketwerkSeite = lazy(() => import('./seiten/Paketwerk').then((m) => ({ default: m.PaketwerkSeite })));
const SchachSeite = lazy(() => import('./schach/Schach').then((m) => ({ default: m.SchachSeite })));
const AtelierSeite = lazy(() => import('./atelier/Atelier').then((m) => ({ default: m.AtelierSeite })));
// E216: Schriftprobe – Leifs Hand für handschrift_schreiben
const Schriftprobe = lazy(() => import('./seiten/Schriftprobe').then((m) => ({ default: m.Schriftprobe })));
const ReaderSeite = lazy(() => import('./reader/Reader').then((m) => ({ default: m.ReaderSeite })));
const EdgeSeite = lazy(() => import('./edge/EdgeSeite')); // E296
const FokusVollbild = lazy(() => import('./seiten/FokusVollbild').then((m) => ({ default: m.FokusVollbild })));

export function App() {
  const qc = useQueryClient();
  const ich = useQuery({ queryKey: ['ich'], queryFn: () => api<Ich>('/api/ich'), retry: false, staleTime: 60_000 });
  const angemeldet = ich.isSuccess;
  useLiveVerbindung(qc, angemeldet);
  useAussehen(angemeldet); // E224

  useEffect(() => {
    const ab = () => {
      qc.clear();
      void qc.invalidateQueries({ queryKey: ['ich'] });
    };
    window.addEventListener('dorf:abgemeldet', ab);
    return () => window.removeEventListener('dorf:abgemeldet', ab);
  }, [qc]);

  if (ich.isPending) return <div className="laden">Das Dorf erwacht …</div>;
  if (!angemeldet) return <Anmelden />;
  // Schnelleingabe (Desktop-Programm, Tastenkürzel): ohne Kopfleiste
  if (location.pathname === '/schnell') return <Schnelleingabe />;
  // E296: Edge-Fenster (Xeneon Edge) – nur Edgar, ohne Kopfleiste und Navigation
  if (location.pathname === '/edge')
    return (
      <Suspense fallback={<div className="laden">Edgar wacht auf …</div>}>
        <EdgeSeite />
        <Toast />
      </Suspense>
    );
  return (
    <>
      <ProgrammMeldungen />
      <KirchturmGlocke />
      <Befehlspalette />
      <Eingang />
      <Waechter />
      <Toast />
      <BibliothekarWirt />
      <Rahmen />
    </>
  );
}

/** Startseite: „Heute“ statt Dorf, wenn so eingestellt (nur beim ersten Aufruf von „/“ nach dem Laden) */
let startGeprueft = false;

function Rahmen() {
  const { pfad } = useOrt();
  // E296: „Im Hauptfenster öffnen“ aus dem Edge-Fenster
  useEffect(() => edgeKanalHoeren((p) => navigieren(p)), []);
  useEffect(() => {
    if (startGeprueft) return;
    startGeprueft = true;
    const start = localStorage.getItem('dorf-start');
    if (pfad === '/' && !location.search && (start === 'heute' || start === 'wartet')) navigieren(`/${start}`, true);
  }, [pfad]);
  // E267: Seiten zählen (Gebäude/Reiter zählt GebaeudeInhalt)
  useEffect(() => {
    const k = seitenSchluessel(pfad);
    if (k) nutzungZaehlen(k);
  }, [pfad]);
  const live = useLiveZustand();
  const design = useDesign();
  const konflikte = useQuery({ queryKey: ['konflikte'], queryFn: () => api<Konflikt[]>('/api/vault/konflikte') });
  const n = konflikte.data?.length ?? 0;
  const freigaben = useQuery({ queryKey: ['freigaben', 'offen'], queryFn: () => api<FreigabeInfo[]>('/api/freigaben?status=offen') });
  const nf = freigaben.data?.length ?? 0;
  // E265: alles, was auf Leif wartet (Freigaben, Rückfragen, neue Ergebnisse, Fälliges)
  const wartet = useQuery({ queryKey: ['wartet'], queryFn: () => api<WartetAuf>('/api/wartet'), staleTime: 20_000, refetchInterval: 5 * 60_000 });
  const nw = wartet.data?.gesamt ?? 0;
  // Plakette am App-Symbol (installierte PWA am Handy/PC): offene Freigaben auf einen Blick; Titel im Browser-Reiter
  useEffect(() => {
    if (!freigaben.data) return;
    const n = navigator as Navigator & { setAppBadge?: (n?: number) => Promise<void>; clearAppBadge?: () => Promise<void> };
    if (nf > 0) void n.setAppBadge?.(nf).catch(() => undefined);
    else void n.clearAppBadge?.().catch(() => undefined);
    document.title = nf > 0 ? `(${nf}) Agentendorf` : 'Agentendorf';
  }, [nf, freigaben.data]);
  // Abmelden: Plakette und Titel zurücksetzen
  useEffect(
    () => () => {
      void (navigator as Navigator & { clearAppBadge?: () => Promise<void> }).clearAppBadge?.().catch(() => undefined);
      document.title = 'Agentendorf';
    },
    [],
  );

  // E257: jedes offene Fenster (Tab) hat seine Seite; die zuletzt benutzten bleiben versteckt gemountet
  const tabs = useTabs();
  const halten = gemountet(tabs);
  useEffect(() => mittelklickAbfangen(), []);
  const seiten = tabs.tabs
    .filter((t) => halten.has(t.id))
    .map((t) => {
      const aktiv = t.id === tabs.aktiv;
      const tabPfad = aktiv ? pfad : new URL(t.url, location.origin).pathname;
      return (
        <TabKontext.Provider key={t.id} value={t.id}>
          <div className="tab-seite" hidden={!aktiv} data-tab={t.id}>
            <SeitenFehler schluessel={tabPfad}>
              <Suspense fallback={design === 'apple' ? <p className="leise a-laden-seite"><span className="a-spinner" /> Lade …</p> : <p className="leise">Lade …</p>}>{seiteFuer(tabPfad)}</Suspense>
            </SeitenFehler>
          </div>
        </TabKontext.Provider>
      );
    });

  // E240: Apple-Oberfläche – gleiche Seiten, andere Schale (Tab-Leiste/Seitenleiste statt Kopfleiste)
  if (design === 'apple')
    return (
      <AppleSchale pfad={pfad} freigaben={nf} konflikte={n} live={live} wartet={nw}>
        <TabLeiste />
        <OfflineSchlange />
        <main>{seiten}</main>
      </AppleSchale>
    );

  const nav = (href: string, text: string, aktiv: boolean) => (
    <a href={href} onClick={linkKlick} className={aktiv ? 'aktiv' : ''}>
      {text}
    </a>
  );

  return (
    <div className="rahmen">
      {/* Kopf + Fensterleiste kleben zusammen oben – sonst sah man die Fenster nach dem Scrollen nicht mehr */}
      <div className="kopf-stapel">
      <header className="kopf">
        <a href="/" onClick={linkKlick} className="marke">
          <img src="/favicon.svg" alt="" width={28} height={28} /> Agentendorf
        </a>
        <nav>
          {nav('/', 'Dorf', pfad === '/' || pfad.startsWith('/gebaeude') || pfad.startsWith('/chats') || pfad.startsWith('/codehaus') || pfad === '/atelier' || pfad === '/schach' || pfad === '/schriftprobe' || pfad.startsWith('/hafen/'))}
          <a href="/wartet" onClick={linkKlick} className={pfad === '/wartet' ? 'aktiv' : ''} data-testid="nav-wartet">
            Wartet{nw > 0 && <span className="ungelesen-zahl" aria-label={`${nw} warten`}>{nw}</span>}
          </a>
          {nav('/heute', 'Heute', pfad === '/heute')}
          {nav('/bibliothek', 'Bibliothek', pfad === '/bibliothek')}
          {nav('/einstellungen', 'Einstellungen', pfad === '/einstellungen' || pfad === '/paketwerk')}
        </nav>
        <div className="status">
          {/* E245: rechts bei den Abzeichen – in der Navigation verdeckte es am Handy die Abzeichen */}
          <button type="button" className="kopf-eingang" title="Eingang: To-do, Termin, Notiz, Auftrag (E)" aria-label="Eingang öffnen" onClick={() => window.dispatchEvent(new Event('dorf:eingang'))}>
            ➕
          </button>
          <LetzteChats variante="dorf" kinder={<><span className="letzte-chats-text">Letzte Chats</span><span className="letzte-chats-symbol" aria-hidden>💬</span></>} />
          <AblageKnopf />
          <TabKnopf />
          <DunkelSchalter />
          <EdgeKnopf variante="dorf" />
          {nf > 0 && (
            <a href="/gebaeude/Rathaus?reiter=freigaben" onClick={linkKlick} className="abzeichen brief" title="Freigaben warten auf dich">
              ✉️ {nf}
            </a>
          )}
          {n > 0 && (
            <a href="/einstellungen#konflikte" onClick={linkKlick} className="abzeichen warnung" title="Konflikte zwischen Geräten">
              {n} Konflikt{n === 1 ? '' : 'e'}
            </a>
          )}
          <span className={`live ${live}`} title={live === 'verbunden' ? 'Live verbunden' : live === 'verbinde' ? 'Verbinde …' : 'Getrennt – verbinde neu'} />
        </div>
      </header>
      <TabLeiste />
      </div>
      <OfflineSchlange />
      <main>{seiten}</main>
    </div>
  );
}

/** E257: Seite zu einem Pfad (Suchparameter liest jede Seite selbst über useOrt – im Tab-Kontext die Adresse ihres Tabs) */
function seiteFuer(pfad: string): React.ReactNode {
  if (pfad === '/') return <Dorfplatz />;
  if (pfad.startsWith('/gebaeude/')) return <GebaeudeSeite id={decodeURIComponent(pfad.slice('/gebaeude/'.length))} />;
  if (pfad === '/heute') return <Heute />;
  if (pfad === '/wartet') return <WartetSeite />;
  if (pfad === '/fokus') return <FokusVollbild />;
  if (pfad === '/atelier') return <AtelierSeite />;
  if (pfad === '/schach') return <SchachSeite />;
  if (pfad === '/hafen/muster') return <MusterKielwasserSeite />;
  if (/^\/hafen\/[0-9a-f-]{36}$/.test(pfad)) return <KielwasserSeite botId={pfad.slice('/hafen/'.length)} />;
  if (pfad === '/schriftprobe') return <Schriftprobe />;
  if (pfad === '/anleitung') return <Anleitung />;
  if (pfad === '/planen') return <WochePlanen />;
  if (pfad === '/wochenreview') return <WochePlanen gefuehrt />;
  if (pfad === '/abschluss') return <TagAbschliessen />;
  if (pfad === '/codehaus/editor') return <CodeEditorSeite />;
  if (pfad === '/codehaus/vscode') return <VsCodeSeite />;
  if (pfad === '/bibliothek') return <Bibliothek />;
  if (pfad === '/lesen') return <ReaderSeite />;
  if (pfad === '/einstellungen') return <Einstellungen />;
  if (pfad === '/paketwerk') return <PaketwerkSeite />;
  if (pfad.startsWith('/chats/')) return <ChatSeite key={pfad} id={decodeURIComponent(pfad.slice('/chats/'.length))} />;
  return <p className="karte">Diese Seite gibt es nicht.</p>;
}

/** E224: 🌙/☀️ – schnell hell/dunkel auf diesem Gerät (Einstellungen → Aussehen für alles Weitere) */
function DunkelSchalter() {
  const [, neu] = useState(0);
  const dunkel = document.documentElement.dataset.dunkel === 'ja';
  return (
    <button
      type="button"
      className="dunkel-schalter"
      title={dunkel ? 'Hell (dieses Gerät)' : 'Dunkel (dieses Gerät)'}
      aria-label={dunkel ? 'Hell schalten' : 'Dunkel schalten'}
      onClick={() => {
        schnellDunkelUmschalten();
        neu((x) => x + 1);
      }}
    >
      {dunkel ? '☀️' : '🌙'}
    </button>
  );
}
