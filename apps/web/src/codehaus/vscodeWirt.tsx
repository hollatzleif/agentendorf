import { useEffect, useLayoutEffect, useRef, useState, useSyncExternalStore } from 'react';
import { api, ApiFehler } from '../api';

/**
 * E317: VS Code bleibt offen, wenn Leif die VS-Code-Seite verlässt.
 *
 * Warum: Jedes Browserfenster von VS Code hat auf dem Server einen eigenen Erweiterungs-Prozess (darin auch die
 * Claude-Code-Erweiterung mit ihrem `claude`). Verschwindet das Fenster – und das tat es, sobald die Seite der App
 * abgebaut wurde –, meldet sich VS Code ordentlich ab, und der Server beendet diesen Prozess SOFORT (nachgelesen in
 * VS Code 1.109.5: extensionHostProcess.ts, `protocol.onDidDispose → onTerminate`). Nur eine abgerissene Verbindung
 * (Gerät im Hintergrund) wartet bis zu 3 h.
 *
 * Darum lebt der Rahmen hier, auf oberster Ebene der App, und wird nie umgehängt (ein umgehängter Rahmen lädt neu).
 * Die Seite meldet nur ihren Platz (`VsCodePlatz`); der Wirt legt den Rahmen fest darüber. Ist kein Platz zu sehen
 * (andere Seite, anderes Fenster der App), bleibt der Rahmen geladen, aber unsichtbar und `inert` – Tasten erreichen
 * ihn dann nie. Beenden nur auf Leifs Klick („Beenden“) oder beim Abmelden.
 *
 * Die Sicherheitsgrenze bleibt wie in E205: nur die Einmal-Adresse, eigener Ursprung, sandbox ohne Top-Navigation,
 * keine Nachrichten aus dem Rahmen.
 */

/**
 * allow-scripts: VS Code ist eine JavaScript-Anwendung. allow-same-origin: sein EIGENER Ursprung (Cookies dorf_coding und
 * vscode-tkn, IndexedDB, Service Worker, WebSocket) – ohne das wäre es ein undurchsichtiger Ursprung ohne Cookies; das
 * Dorf erreicht es damit nicht. allow-forms: Eingabeformulare in VS Code. allow-popups (+ -to-escape-sandbox): Links aus
 * VS Code (Doku, GitHub) öffnen als gewöhnlicher Tab. allow-downloads: Dateien aus dem Explorer herunterladen.
 * allow-modals: Rückfragen des Browsers (z. B. „Seite verlassen?“ bei Ungespeichertem).
 */
export const RAHMEN_RECHTE = 'allow-scripts allow-same-origin allow-forms allow-popups allow-popups-to-escape-sandbox allow-downloads allow-modals';
/** Zwischenablage (Kopieren/Einfügen in Editor und Terminal), Tastaturbelegung (VS Code erkennt so die deutsche Tastatur), Vollbild */
export const RAHMEN_ERLAUBT = 'clipboard-read; clipboard-write; keyboard-map; fullscreen';

export type VsCodeStand = {
  /** der offene Rahmen (null = VS Code ist zu) */
  rahmen: { url: string; nr: number; projekt: string } | null;
  laedt: boolean;
  geladen: boolean;
  fehler: string;
  /** zuletzt geöffnetes Projekt (bleibt nach „Beenden“, für „VS Code öffnen“) */
  projekt: string;
};

let stand: VsCodeStand = { rahmen: null, laedt: false, geladen: false, fehler: '', projekt: '' };
const hoerer = new Set<() => void>();
const plaetze = new Set<HTMLElement>();
let nr = 0;

function setzen(neu: Partial<VsCodeStand>) {
  stand = { ...stand, ...neu };
  for (const h of hoerer) h();
}
function abo(h: () => void) {
  hoerer.add(h);
  return () => hoerer.delete(h);
}

export function useVsCode(): VsCodeStand {
  return useSyncExternalStore(abo, () => stand);
}

/** VS Code (neu) öffnen – jedes Laden braucht eine frische Einmal-Adresse (die Karte gilt 60 s und nur einmal) */
export async function vscodeOeffnen(projekt: string) {
  const meine = ++nr;
  setzen({ laedt: true, fehler: '', projekt });
  try {
    // wie vscodeLink (CodehausUebersicht) – hier ausgeschrieben, damit der Wirt die Übersicht nicht ins erste Paket zieht
    const { url } = await api<{ url: string }>(projekt ? `/api/coding/oeffnen?projekt=${encodeURIComponent(projekt)}&json=1` : '/api/coding/oeffnen?json=1');
    if (meine === nr) setzen({ rahmen: { url, nr: meine, projekt }, laedt: false, geladen: false });
  } catch (e) {
    if (meine === nr) setzen({ laedt: false, fehler: e instanceof ApiFehler ? e.message : 'VS Code ließ sich nicht öffnen.' });
  }
}

/** VS Code schließen – was darin läuft (auch die Claude-Erweiterung), endet auf dem Server */
export function vscodeBeenden() {
  nr++;
  setzen({ rahmen: null, laedt: false, geladen: false, fehler: '' });
}

/** Platzhalter auf der VS-Code-Seite: Hier soll der Rahmen liegen, solange er zu sehen ist */
export function VsCodePlatz() {
  const ref = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    plaetze.add(el);
    window.dispatchEvent(new Event('dorf:vscode-platz'));
    return () => {
      plaetze.delete(el);
      window.dispatchEvent(new Event('dorf:vscode-platz'));
    };
  }, []);
  return <div ref={ref} className="vs-platz" data-testid="vscode-platz" />;
}

type Lage = { x: number; y: number; b: number; h: number } | null;

/** der sichtbare Platz (eine VS-Code-Seite kann in mehreren Fenstern der App stecken – nur eine ist zu sehen) */
function lage(): Lage {
  for (const p of plaetze) {
    const r = p.getBoundingClientRect();
    if (r.width > 0 && r.height > 0) return { x: r.left, y: r.top, b: r.width, h: r.height };
  }
  return null;
}

export function VsCodeWirt() {
  const s = useVsCode();
  const [ort, setOrt] = useState<Lage>(null);
  const letzte = useRef<Lage>(null);
  const rahmenRef = useRef<HTMLIFrameElement>(null);

  // Abmelden baut die App ab: dann ist VS Code zu (die Einmal-Adresse gälte ohnehin nicht noch einmal)
  useEffect(() => () => vscodeBeenden(), []);

  useEffect(() => {
    if (!s.rahmen) return;
    const messen = () => {
      const l = lage();
      const alt = letzte.current;
      if (l === alt || (l && alt && l.x === alt.x && l.y === alt.y && l.b === alt.b && l.h === alt.h)) return;
      letzte.current = l;
      setOrt(l);
    };
    messen();
    const ro = new ResizeObserver(messen);
    const beobachten = () => {
      ro.disconnect();
      for (const p of plaetze) ro.observe(p);
      messen();
    };
    beobachten();
    window.addEventListener('dorf:vscode-platz', beobachten);
    window.addEventListener('resize', messen);
    window.addEventListener('scroll', messen, true);
    // Verschiebungen ohne Größenänderung (Kopfleiste, Fensterleiste der App) – selten, darum gemächlich
    const t = setInterval(messen, 700);
    return () => {
      ro.disconnect();
      window.removeEventListener('dorf:vscode-platz', beobachten);
      window.removeEventListener('resize', messen);
      window.removeEventListener('scroll', messen, true);
      clearInterval(t);
    };
  }, [s.rahmen]);

  // unsichtbar: Fokus heraus (Tasten gingen sonst in ein verstecktes VS Code)
  const zuSehen = !!ort;
  useEffect(() => {
    if (!zuSehen && rahmenRef.current && document.activeElement === rahmenRef.current) rahmenRef.current.blur();
  }, [zuSehen]);

  if (!s.rahmen) return null;
  const l = ort ?? letzte.current;
  return (
    <div
      className={`vs-wirt${zuSehen ? '' : ' versteckt'}`}
      data-testid="vscode-wirt"
      inert={!zuSehen}
      aria-hidden={!zuSehen}
      style={l ? { left: l.x, top: l.y, width: l.b, height: l.h } : { left: 0, top: 0, width: 1, height: 1 }}
    >
      <iframe
        key={s.rahmen.nr}
        ref={rahmenRef}
        src={s.rahmen.url}
        title="VS Code"
        className="vs-rahmen"
        sandbox={RAHMEN_RECHTE}
        allow={RAHMEN_ERLAUBT}
        referrerPolicy="no-referrer"
        onLoad={() => setzen({ geladen: true })}
        data-testid="vscode-rahmen"
      />
    </div>
  );
}
