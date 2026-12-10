// E259: PDF im Reader – pdf.js mit Textebene (auswählbar), Miniaturen, Zoom, Suche, Werkzeuge wie in Acrobat.
// E272: Schreiben wie in GoodNotes – der Pencil schreibt, der Finger verschiebt; jede Anmerkung ist ein Eintrag mit Kennung
// (id → NM im PDF), ↶/↷ statt Karte, gespeichert wird automatisch (nur der Unterschied zum letzten Stand auf dem Server:
// neue Einträge + „entfernen“ für zurückgenommene). Nach eigenem Speichern wird NICHT neu geladen (Scrollstand bleibt) –
// die gespeicherten Einträge bleiben als Überlagerung sichtbar. Seiten drehen/löschen/verschieben wird sofort gespeichert.
// Koordinaten: pdf.js convertToPdfPoint (PDF-Nutzerraum) – der Rechenraum rechnet mit page.transformation_matrix um.
import { useCallback, useEffect, useImperativeHandle, useMemo, useRef, useState, forwardRef, type ReactNode } from 'react';
import * as pdfjs from 'pdfjs-dist';
import workerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url';
import type { ReaderInfo } from '@dorf/shared';
import { api, ApiFehler, rohUrl } from '../api';
import { useEdge } from '../edge';
import { AuswahlLeiste, EingabeDialog, standardAktionen, useDomAuswahl, type Auswahl, type AuswahlAktion } from './AuswahlLeiste';

pdfjs.GlobalWorkerOptions.workerSrc = workerUrl;

type Rechteck = [number, number, number, number];
type Punkt = [number, number];
export type ReaderOp =
  | { art: 'markieren'; seite: number; rechtecke: Rechteck[]; farbe?: string; notiz?: string; id?: string }
  | { art: 'unterstreichen'; seite: number; rechtecke: Rechteck[]; farbe?: string; id?: string }
  | { art: 'durchstreichen'; seite: number; rechtecke: Rechteck[]; farbe?: string; id?: string }
  | { art: 'notiz'; seite: number; punkt: Punkt; text: string; id?: string }
  | { art: 'freihand'; seite: number; pfade: Punkt[][]; farbe?: string; breite?: number; id?: string }
  | { art: 'entfernen'; seite: number; id: string }
  | { art: 'drehen'; seite: number; grad: 90 | 180 | 270 }
  | { art: 'loeschen'; seite: number }
  | { art: 'reihenfolge'; seiten: number[] }
  | { art: 'text_ersetzen'; seite?: number; alt: string; neu: string; rechteck?: Rechteck };

export type Werkzeug = 'auswahl' | 'stift' | 'radierer' | 'notiz';
/** Textmarker (Markieren, Unterstreichen) */
export const FARBEN = ['#ffd400', '#7ee081', '#6cc5ff', '#ff8ac2', '#ff6b4a'];
/** E272: Stift – erst Schreibfarben, dann die Marker */
export const STIFT_FARBEN = ['#1c1c1e', '#1e5ae0', '#e0281e', ...FARBEN];
/** Strichbreite in PDF-Punkten (eine Ink-Anmerkung hat genau eine Breite) */
export const STAERKEN = [
  ['fein', 1],
  ['mittel', 2],
  ['dick', 4],
] as const;

/** Anmerkungen, die ↶/↷ zurücknehmen kann (Seitenänderungen gehen sofort und über das Rathaus) */
type AnmerkungOp = Extract<ReaderOp, { art: 'markieren' | 'unterstreichen' | 'durchstreichen' | 'notiz' | 'freihand' | 'text_ersetzen' }>;
interface Eintrag {
  id: string;
  op: AnmerkungOp;
}
type Schritt = { art: 'hinzu' | 'weg'; e: Eintrag };
export type SpeicherStand = 'gespeichert' | 'ungespeichert' | 'speichert' | 'fehler';
export interface ReaderStand {
  zurueck: boolean;
  vor: boolean;
  speichern: SpeicherStand;
}
const AUTOSPEICHERN_MS = 4000;
const neueId = () => (crypto.randomUUID?.() ?? `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`).replace(/[^A-Za-z0-9_-]/g, '');

/** was an den Server geht: neue Einträge (mit Kennung) und für verschwundene gespeicherte ein „entfernen“ bzw. das umgekehrte Ersetzen */
type Aenderung = { op: ReaderOp; e: Eintrag; hinzu: boolean };
function unterschied(sichtbar: Eintrag[], server: Map<string, Eintrag>): Aenderung[] {
  const da = new Set(sichtbar.map((e) => e.id));
  const aus: Aenderung[] = [];
  for (const [id, e] of server) {
    if (da.has(id)) continue;
    if (e.op.art === 'text_ersetzen') {
      // leerer neuer Text lässt sich nicht zurückersetzen – dann bleibt es im Server-Stand (selten)
      if (e.op.neu) aus.push({ e, hinzu: false, op: { art: 'text_ersetzen', ...(e.op.seite ? { seite: e.op.seite } : {}), alt: e.op.neu, neu: e.op.alt, ...(e.op.rechteck ? { rechteck: e.op.rechteck } : {}) } });
    } else aus.push({ e, hinzu: false, op: { art: 'entfernen', seite: e.op.seite, id } });
  }
  for (const e of sichtbar) if (!server.has(e.id)) aus.push({ e, hinzu: true, op: e.op.art === 'text_ersetzen' ? e.op : { ...e.op, id: e.id } });
  return aus;
}

export interface PdfSteuerung {
  zoom: (f: number | 'breite') => void;
  zuSeite: (n: number) => void;
  blaettern: (d: 1 | -1) => void;
  sucheFokus: () => void;
  speichern: () => void;
  rueckgaengig: () => void;
  wiederholen: () => void;
}

interface Props {
  info: ReaderInfo;
  /** Seite beim Öffnen */
  startSeite?: number;
  werkzeug: Werkzeug;
  /** Textmarker-Farbe */
  farbe: string;
  /** E272: Stift */
  stiftFarbe: string;
  stiftBreite: number;
  /** auch der Finger schreibt (Geräte ohne Pencil) */
  fingerSchreibt: boolean;
  ablegen: (text: string) => void;
  meldung: (t: string) => void;
  /** ↶/↷ möglich, Speicher-Zustand (für den Kopf) */
  beiStand: (s: ReaderStand) => void;
  beiSeite: (seite: number, gesamt: number) => void;
  geaendert: () => void;
  leisteRechts?: ReactNode;
}

const rechteckAus = (vp: pdfjs.PageViewport, x0: number, y0: number, x1: number, y1: number): Rechteck => {
  const [a, b] = vp.convertToPdfPoint(x0, y0) as [number, number];
  const [c, d] = vp.convertToPdfPoint(x1, y1) as [number, number];
  return [Math.min(a, c), Math.min(b, d), Math.max(a, c), Math.max(b, d)];
};
const inViewport = (vp: pdfjs.PageViewport, r: Rechteck) => {
  const [a, b] = vp.convertToViewportPoint(r[0], r[1]) as [number, number];
  const [c, d] = vp.convertToViewportPoint(r[2], r[3]) as [number, number];
  return { x: Math.min(a, c), y: Math.min(b, d), w: Math.abs(c - a), h: Math.abs(d - b) };
};

export const PdfReader = forwardRef<PdfSteuerung, Props>(function PdfReader({ info, startSeite, werkzeug, farbe, stiftFarbe, stiftBreite, fingerSchreibt, ablegen, meldung, beiStand, beiSeite, geaendert, leisteRechts }, ref) {
  const [doc, setDoc] = useState<pdfjs.PDFDocumentProxy | null>(null);
  const [fehler, setFehler] = useState('');
  const [groesse, setGroesse] = useState<{ w: number; h: number } | null>(null); // erste Seite, Skala 1
  const [zoom, setZoom] = useState<number | 'breite'>('breite');
  const [breite, setBreite] = useState<number | null>(null); // erst gemessen zeichnen – sonst zweimal (Auswahl ginge verloren)
  // E293: Xeneon Edge quer – Seiten nebeneinander, „breite“ heißt dann „ganze Seite in der Höhe“
  const edge = useEdge();
  const quer = edge === 'quer';
  const [hoehe, setHoehe] = useState<number | null>(null);
  // E272: sichtbare Einträge + Verlauf; `server` = was davon (Stand der letzten Antwort) schon im PDF auf dem Server steckt
  const [eintraege, setEintraege] = useState<Eintrag[]>([]);
  const [rueck, setRueck] = useState<Schritt[]>([]);
  const [vor, setVor] = useState<Schritt[]>([]);
  const [server, setServer] = useState<Map<string, Eintrag>>(() => new Map());
  const [speicherFehler, setSpeicherFehler] = useState(false);
  const [strichLaeuft, setStrichLaeuft] = useState(false);
  const [miniaturen, setMiniaturen] = useState(() => window.innerWidth > 900);
  const [aktuell, setAktuell] = useState(1);
  const [suche, setSuche] = useState('');
  const [treffer, setTreffer] = useState<number[] | null>(null);
  const [dialog, setDialog] = useState<null | { titel: string; hinweis?: string; start: string; ok: (t: string) => void }>(null);
  const [speichert, setSpeichert] = useState(false);
  /** angezeigte Fassung (neu laden nur bei fremden Änderungen oder nach Seitenänderungen) */
  const [version, setVersion] = useState(info.version);
  /** Grundlage fürs nächste Speichern – nach eigenem Speichern die neue Version, ohne neu zu laden */
  const basis = useRef(info.version);
  /** Versionen, die wir selbst erzeugt haben (die Live-Meldung dazu ist kein fremder Stand) */
  const eigene = useRef(new Set<string>());
  /** auf dem Server liegt schon etwas, das die angezeigte Fassung noch nicht hat (darum kein Neuladen bei fremdem Stand ohne Rückfrage) */
  const stiftAktiv = useRef(false);
  const flaeche = useRef<HTMLDivElement>(null);
  const suchFeld = useRef<HTMLInputElement>(null);
  const viewports = useRef(new Map<number, pdfjs.PageViewport>());
  const texte = useRef(new Map<number, string>());
  const [auswahl, auswahlWeg] = useDomAuswahl(flaeche, werkzeug === 'auswahl');

  // Laden (neu bei neuer Version – die Adresse bekommt die Version, damit nichts aus dem Zwischenspeicher kommt)
  useEffect(() => {
    let weg = false;
    setDoc(null);
    setFehler('');
    texte.current.clear();
    // neu geladen: alles Gespeicherte steckt jetzt im PDF selbst
    basis.current = version;
    setEintraege([]);
    setServer(new Map());
    setRueck([]);
    setVor([]);
    const aufgabe = pdfjs.getDocument({ url: `${rohUrl(info.pfad)}&v=${(version ?? '').slice(0, 12)}`, withCredentials: true });
    aufgabe.promise
      .then(async (d) => {
        if (weg) return;
        const s = await d.getPage(1);
        const vp = s.getViewport({ scale: 1 });
        setGroesse({ w: vp.width, h: vp.height });
        setDoc(d);
      })
      .catch((e: Error) => !weg && setFehler(e.message));
    return () => {
      weg = true;
      void aufgabe.destroy();
    };
  }, [info.pfad, version]);

  const offen = useMemo(() => unterschied(eintraege, server), [eintraege, server]);
  const speichertRef = useRef(false);

  // äußere Version ändert sich (Live) – eigene Speicherungen zählen nicht; fremde laden nur ohne Ungespeichertes neu
  useEffect(() => {
    const v = info.version;
    if (!v || v === basis.current || eigene.current.has(v) || speichertRef.current) return;
    if (offen.length) meldung('Die Datei wurde woanders geändert – deine Striche werden als Konfliktkopie daneben gespeichert.');
    else setVersion(v);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [info.version]);

  useEffect(
    () => beiStand({ zurueck: rueck.length > 0, vor: vor.length > 0, speichern: speichert ? 'speichert' : speicherFehler && offen.length ? 'fehler' : offen.length ? 'ungespeichert' : 'gespeichert' }),
    [rueck.length, vor.length, speichert, speicherFehler, offen.length, beiStand],
  );

  // Breite der Fläche
  useEffect(() => {
    const f = flaeche.current;
    if (!f) return;
    // kleine Änderungen (Scrollleiste taucht auf) zeichnen nicht neu
    const ro = new ResizeObserver(() => {
      const b = Math.max(240, Math.min(f.clientWidth - 32, 1400));
      setBreite((alt) => (alt !== null && Math.abs(alt - b) < 40 ? alt : b));
      // Höhe ohne Innenabstand (oben + Platz für die Schnellleiste unten, siehe edge.css)
      const st = getComputedStyle(f);
      const h = Math.max(160, f.clientHeight - parseFloat(st.paddingTop) - parseFloat(st.paddingBottom) - 4);
      setHoehe((alt) => (alt !== null && Math.abs(alt - h) < 12 ? alt : h));
    });
    ro.observe(f);
    return () => ro.disconnect();
  }, [doc, quer]);

  const skala = groesse && breite ? (zoom === 'breite' ? (quer && hoehe ? Math.min(hoehe / groesse.h, breite / groesse.w, 2.2) : Math.min(breite / groesse.w, 2.2)) : zoom) : 1;

  // Startseite einmal anspringen
  const angesprungen = useRef(false);
  useEffect(() => {
    if (!doc || angesprungen.current || !startSeite) return;
    angesprungen.current = true;
    requestAnimationFrame(() => zuSeite(startSeite));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [doc]);

  const zuSeite = useCallback((n: number) => {
    const el = flaeche.current?.querySelector(`.reader-seite[data-seite="${n}"]`);
    el?.scrollIntoView({ block: 'start', inline: 'start' });
  }, []);

  // aktuelle Seite aus dem Scrollstand
  useEffect(() => {
    const f = flaeche.current;
    if (!f || !doc) return;
    const pruefen = () => {
      const r = f.getBoundingClientRect();
      // E293: quer liegen die Seiten nebeneinander – dann zählt die linke Kante
      const mitte = quer ? r.left + f.clientWidth / 4 : r.top + f.clientHeight / 3;
      let beste = 1;
      for (const el of f.querySelectorAll<HTMLElement>('.reader-seite')) {
        const b = el.getBoundingClientRect();
        if ((quer ? b.left : b.top) <= mitte) beste = Number(el.dataset.seite);
        else break;
      }
      setAktuell(beste);
    };
    pruefen();
    f.addEventListener('scroll', pruefen, { passive: true });
    // E293: quer dreht das Mausrad die Seiten seitwärts (Strg/⌘ + Rad bleibt beim Browser-Zoom)
    const rad = (e: WheelEvent) => {
      if (!quer || e.ctrlKey || e.metaKey || Math.abs(e.deltaX) >= Math.abs(e.deltaY)) return;
      if (f.scrollWidth <= f.clientWidth) return;
      e.preventDefault();
      f.scrollLeft += e.deltaMode === 1 ? e.deltaY * 32 : e.deltaY;
    };
    f.addEventListener('wheel', rad, { passive: false });
    return () => {
      f.removeEventListener('scroll', pruefen);
      f.removeEventListener('wheel', rad);
    };
  }, [doc, skala, quer]);
  useEffect(() => {
    if (doc) beiSeite(aktuell, doc.numPages);
  }, [aktuell, doc, beiSeite]);

  const opHinzu = useCallback((o: ReaderOp) => {
    if (o.art === 'drehen' || o.art === 'loeschen' || o.art === 'reihenfolge' || o.art === 'entfernen') return;
    const e: Eintrag = { id: neueId(), op: o };
    setEintraege((l) => [...l, e]);
    setRueck((r) => [...r, { art: 'hinzu', e }]);
    setVor([]);
  }, []);

  /** Radierer: Einträge wegnehmen (ein Schritt je Eintrag) */
  const wegnehmen = useCallback((ids: string[]) => {
    if (!ids.length) return;
    setEintraege((l) => {
      const weg = l.filter((e) => ids.includes(e.id));
      if (weg.length) setRueck((r) => [...r, ...weg.map((e) => ({ art: 'weg' as const, e }))]);
      return l.filter((e) => !ids.includes(e.id));
    });
    setVor([]);
  }, []);

  const anwenden = (s: Schritt, umgekehrt: boolean) => {
    const hinzu = (s.art === 'hinzu') !== umgekehrt;
    setEintraege((l) => (hinzu ? (l.some((e) => e.id === s.e.id) ? l : [...l, s.e]) : l.filter((e) => e.id !== s.e.id)));
  };
  const rueckgaengig = useCallback(() => {
    const s = rueck[rueck.length - 1];
    if (!s) return;
    anwenden(s, true);
    setRueck((r) => r.slice(0, -1));
    setVor((v) => [...v, s]);
  }, [rueck]);
  const wiederholen = useCallback(() => {
    const s = vor[vor.length - 1];
    if (!s) return;
    anwenden(s, false);
    setVor((v) => v.slice(0, -1));
    setRueck((r) => [...r, s]);
  }, [vor]);

  /** Rechtecke der aktuellen Textauswahl je Seite (PDF-Koordinaten) */
  const auswahlRechtecke = useCallback(() => {
    const s = window.getSelection();
    const f = flaeche.current;
    const je = new Map<number, Rechteck[]>();
    if (!s || !s.rangeCount || !f) return je;
    const seiten = [...f.querySelectorAll<HTMLElement>('.reader-seite')].map((el) => ({ el, box: el.getBoundingClientRect(), nr: Number(el.dataset.seite) }));
    for (const r of s.getRangeAt(0).getClientRects()) {
      if (r.width < 1 || r.height < 1) continue;
      const mx = r.left + r.width / 2;
      const my = r.top + r.height / 2;
      const p = seiten.find((x) => mx >= x.box.left && mx <= x.box.right && my >= x.box.top && my <= x.box.bottom);
      const vp = p && viewports.current.get(p.nr);
      if (!p || !vp) continue;
      const l = je.get(p.nr) ?? [];
      l.push(rechteckAus(vp, r.left - p.box.left, r.top - p.box.top, r.right - p.box.left, r.bottom - p.box.top));
      je.set(p.nr, l);
    }
    return je;
  }, []);

  const ausAuswahl = useCallback(
    (art: 'markieren' | 'unterstreichen' | 'durchstreichen', notiz?: string) => {
      const je = auswahlRechtecke();
      if (!je.size) return meldung('Die Auswahl liegt auf keiner Seite.');
      for (const [seite, rechtecke] of je) {
        for (let i = 0; i < rechtecke.length; i += 200) {
          const teil = rechtecke.slice(i, i + 200);
          opHinzu(art === 'markieren' ? { art, seite, rechtecke: teil, farbe, ...(notiz && i === 0 ? { notiz } : {}) } : { art, seite, rechtecke: teil, ...(art === 'unterstreichen' ? { farbe } : {}) });
        }
      }
      window.getSelection()?.removeAllRanges();
    },
    [auswahlRechtecke, farbe, meldung, opHinzu],
  );

  const textAendern = useCallback(
    (a: Auswahl) => {
      const je = auswahlRechtecke();
      const [seite, rechtecke] = [...je.entries()][0] ?? [];
      const alt = a.text.replace(/\s+/g, ' ').trim();
      if (!info.aenderbar) return meldung(info.rechenraum ? 'Diese Datei lässt sich nicht ändern.' : 'Ändern geht nur mit Rechenraum.');
      setDialog({
        titel: 'Text ändern',
        hinweis: `Statt „${alt.length > 80 ? `${alt.slice(0, 77)}…` : alt}“ soll dort stehen:`,
        start: alt,
        ok: (neu) => {
          setDialog(null);
          if (neu === alt) return;
          // Rahmen etwas größer, damit Buchstaben am Rand sicher drin sind
          const rechteck: Rechteck | undefined = rechtecke?.length
            ? [Math.min(...rechtecke.map((r) => r[0])) - 2, Math.min(...rechtecke.map((r) => r[1])) - 2, Math.max(...rechtecke.map((r) => r[2])) + 2, Math.max(...rechtecke.map((r) => r[3])) + 2]
            : undefined;
          opHinzu({ art: 'text_ersetzen', ...(seite ? { seite } : {}), alt, neu, ...(rechteck ? { rechteck } : {}) });
          window.getSelection()?.removeAllRanges();
        },
      });
    },
    [auswahlRechtecke, info.aenderbar, info.rechenraum, meldung, opHinzu],
  );

  const aktionen: AuswahlAktion[] = useMemo(
    () => [
      { id: 'markieren', titel: 'Markieren', symbol: '🖍️', tun: () => ausAuswahl('markieren') },
      { id: 'unterstreichen', titel: 'Unterstreichen', symbol: 'U̲', tun: () => ausAuswahl('unterstreichen'), mehr: true },
      { id: 'durchstreichen', titel: 'Durchstreichen', symbol: 'S̶', tun: () => ausAuswahl('durchstreichen'), mehr: true },
      {
        id: 'notiz',
        titel: 'Notiz',
        symbol: '📝',
        mehr: true,
        tun: () => {
          const je = auswahlRechtecke();
          setDialog({
            titel: 'Notiz zur Stelle',
            start: '',
            ok: (t) => {
              setDialog(null);
              if (!t.trim()) return;
              for (const [seite, rechtecke] of je) opHinzu({ art: 'markieren', seite, rechtecke: rechtecke.slice(0, 200), farbe, notiz: t });
              window.getSelection()?.removeAllRanges();
            },
          });
        },
      },
      ...(info.aenderbar ? [{ id: 'text', titel: 'Text ändern', symbol: '✏️', tun: textAendern }] : []),
      ...standardAktionen(info.pfad, ablegen),
    ],
    [ausAuswahl, auswahlRechtecke, textAendern, info.aenderbar, info.pfad, ablegen, farbe, opHinzu],
  );

  // E272: automatisch speichern – immer nur den Unterschied zum Stand auf dem Server
  const zustand = useRef({ eintraege, server, offen });
  zustand.current = { eintraege, server, offen };
  const nochmal = useRef(false);
  const speichern = useCallback(async (): Promise<boolean> => {
    if (speichertRef.current) {
      nochmal.current = true;
      return false;
    }
    const { server: auf, offen: alle } = zustand.current;
    if (!alle.length) return true;
    const teil = alle.slice(0, 500);
    const ops = teil.map((a) => a.op);
    speichertRef.current = true;
    setSpeichert(true);
    let ok = false;
    try {
      const r = await api<{ version: string; hinweise: string[]; konflikt?: string; archiv: string }>('/api/reader/aendern', { body: { pfad: info.pfad, basisVersion: basis.current ?? undefined, operationen: ops.slice(0, 500) } });
      if (r.konflikt) {
        meldung(`Die Datei wurde inzwischen geändert – deine Fassung liegt als Konfliktkopie daneben: ${r.konflikt}`);
        // die Konfliktkopie hat alles – hier neu laden, damit nichts doppelt gespeichert wird
        setVersion(r.version);
      } else {
        eigene.current.add(r.version);
        basis.current = r.version;
        // neuer Server-Stand = alter + genau das Gesendete (was inzwischen dazukam, bleibt offen)
        const neu = new Map(auf);
        for (const a of teil) a.hinzu ? neu.set(a.e.id, a.e) : neu.delete(a.e.id);
        setServer(neu);
        if (alle.length > teil.length) nochmal.current = true;
        if (r.hinweise.length) meldung(`Hinweis: ${r.hinweise.join(' ')}`);
      }
      setSpeicherFehler(false);
      ok = true;
      geaendert();
    } catch (e) {
      setSpeicherFehler(true);
      meldung(`Nicht gespeichert: ${e instanceof ApiFehler ? e.message : String(e)}`);
    } finally {
      speichertRef.current = false;
      setSpeichert(false);
    }
    if (nochmal.current) {
      nochmal.current = false;
      queueMicrotask(() => void speichernRef.current());
    }
    return ok;
  }, [info.pfad, meldung, geaendert]);
  const speichernRef = useRef(speichern);
  speichernRef.current = speichern;

  // 4 s nach der letzten Änderung – nie mitten im Strich, nicht nach einem Fehler (dann tippt Leif auf „erneut“)
  useEffect(() => {
    if (!offen.length || strichLaeuft || speicherFehler) return;
    const t = window.setTimeout(() => void speichernRef.current(), AUTOSPEICHERN_MS);
    return () => window.clearTimeout(t);
  }, [offen, strichLaeuft, speicherFehler]);

  // Tab versteckt → sofort; Reader verlassen → mit keepalive (die Seite ist dann schon weg)
  useEffect(() => {
    const f = () => document.visibilityState === 'hidden' && void speichernRef.current();
    document.addEventListener('visibilitychange', f);
    return () => {
      document.removeEventListener('visibilitychange', f);
      const ops = zustand.current.offen.slice(0, 500).map((a) => a.op);
      if (ops.length && !speichertRef.current)
        void fetch('/api/reader/aendern', { method: 'POST', keepalive: true, credentials: 'same-origin', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ pfad: info.pfad, basisVersion: basis.current ?? undefined, operationen: ops }) }).catch(() => undefined);
    };
  }, [info.pfad]);

  /** Seitenänderungen sofort – vorher die Striche speichern (ihre Seitenzahlen würden sonst verrutschen), danach neu laden */
  const seiteSofort = useCallback(
    async (op: ReaderOp) => {
      if (zustand.current.offen.length && !(await speichern())) return;
      try {
        const r = await api<{ version: string; konflikt?: string }>('/api/reader/aendern', { body: { pfad: info.pfad, basisVersion: basis.current ?? undefined, operationen: [op] } });
        if (r.konflikt) meldung(`Konfliktkopie: ${r.konflikt}`);
        eigene.current.add(r.version);
        setVersion(r.version);
        geaendert();
      } catch (e) {
        meldung(e instanceof ApiFehler ? e.message : String(e));
      }
    },
    [speichern, info.pfad, meldung, geaendert],
  );

  const suchen = useCallback(async () => {
    if (!doc || !suche.trim()) return setTreffer(null);
    const q = suche.toLowerCase().replace(/\s+/g, ' ');
    const aus: number[] = [];
    for (let i = 1; i <= doc.numPages; i++) {
      let t = texte.current.get(i);
      if (t === undefined) {
        const tc = await (await doc.getPage(i)).getTextContent();
        t = tc.items
          .map((x) => ('str' in x ? x.str : ''))
          .join(' ')
          .toLowerCase()
          .replace(/\s+/g, ' ');
        texte.current.set(i, t);
      }
      if (t.includes(q)) aus.push(i);
    }
    setTreffer(aus);
    if (aus[0]) zuSeite(aus.find((n) => n > aktuell) ?? aus[0]);
  }, [doc, suche, aktuell, zuSeite]);

  useImperativeHandle(
    ref,
    () => ({
      zoom: (f) => setZoom((z) => (f === 'breite' ? 'breite' : Math.max(0.3, Math.min(5, (z === 'breite' ? skala : z) * f)))),
      zuSeite,
      blaettern: (d) => zuSeite(Math.max(1, Math.min(doc?.numPages ?? 1, aktuell + d))),
      sucheFokus: () => suchFeld.current?.focus(),
      speichern: () => {
        setSpeicherFehler(false);
        void speichern();
      },
      rueckgaengig,
      wiederholen,
    }),
    [skala, zuSeite, speichern, doc, aktuell, rueckgaengig, wiederholen],
  );

  // Verlassen mit Ungespeichertem (Browser schließen – innerhalb der App speichert das Aufräumen oben mit keepalive)
  useEffect(() => {
    if (!offen.length) return;
    const warnen = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener('beforeunload', warnen);
    return () => window.removeEventListener('beforeunload', warnen);
  }, [offen.length]);

  // E272: Safari scrollt sonst mit dem Pencil (oder startet Scribble) – Berührungen des Stifts und, solange er schreibt,
  // auch die des Handballens werden hier abgefangen; Finger allein scrollen und zoomen wie gewohnt
  const werkzeugRef = useRef(werkzeug);
  werkzeugRef.current = werkzeug;
  useEffect(() => {
    const f = flaeche.current;
    if (!f) return;
    const bremsen = (e: TouchEvent) => {
      const w = werkzeugRef.current;
      const stylus = [...e.touches].some((t) => (t as Touch & { touchType?: string }).touchType === 'stylus');
      if (stiftAktiv.current || (stylus && (w === 'stift' || w === 'radierer'))) e.preventDefault();
    };
    f.addEventListener('touchstart', bremsen, { passive: false });
    f.addEventListener('touchmove', bremsen, { passive: false });
    return () => {
      f.removeEventListener('touchstart', bremsen);
      f.removeEventListener('touchmove', bremsen);
    };
  }, [doc]);

  if (fehler) return <p className="fehler">PDF konnte nicht angezeigt werden: {fehler}</p>;
  const n = doc?.numPages ?? 0;

  return (
    <div className="reader-pdf">
      <div className="reader-werkzeuge-unter" role="toolbar" aria-label="Seite und Suche">
        <button type="button" className="klein" aria-pressed={miniaturen} onClick={() => setMiniaturen((m) => !m)} title="Miniaturen">
          ▤
        </button>
        <span className="reader-seitenzahl" data-testid="reader-seite">
          <input
            aria-label="Seite"
            inputMode="numeric"
            value={aktuell}
            onChange={(e) => {
              const z = Number(e.target.value);
              if (z >= 1 && z <= n) zuSeite(z);
            }}
          />{' '}
          / {n || '…'}
        </span>
        <button type="button" className="klein" onClick={() => setZoom((z) => Math.max(0.3, (z === 'breite' ? skala : z) / 1.2))} aria-label="Verkleinern">
          −
        </button>
        <button type="button" className="klein" onClick={() => setZoom('breite')} aria-label="Seitenbreite" title={quer ? 'Ganze Seite' : 'Seitenbreite'}>
          {Math.round(skala * 100)} %
        </button>
        <button type="button" className="klein" onClick={() => setZoom((z) => Math.min(5, (z === 'breite' ? skala : z) * 1.2))} aria-label="Vergrößern">
          +
        </button>
        <form
          className="reader-suche"
          onSubmit={(e) => {
            e.preventDefault();
            void suchen();
          }}
        >
          <input ref={suchFeld} type="search" placeholder="Im PDF suchen" value={suche} onChange={(e) => setSuche(e.target.value)} aria-label="Im PDF suchen" />
          {treffer && (
            <span className="leise" data-testid="reader-treffer">
              {treffer.length ? `${treffer.length} ${treffer.length === 1 ? 'Seite' : 'Seiten'}: ` : 'nichts gefunden'}
              {treffer.slice(0, 12).map((t) => (
                <button key={t} type="button" className="klein" onClick={() => zuSeite(t)}>
                  {t}
                </button>
              ))}
            </span>
          )}
        </form>
        {info.aenderbar && (
          <span className="reader-seitenknoepfe">
            <button type="button" className="klein" title="Diese Seite drehen" onClick={() => void seiteSofort({ art: 'drehen', seite: aktuell, grad: 90 })}>
              ⟳ Seite
            </button>
            <button type="button" className="klein" title="Diese Seite eins nach vorne" disabled={aktuell <= 1} onClick={() => void seiteSofort({ art: 'reihenfolge', seiten: tauschen(n, aktuell, aktuell - 1) })}>
              ↑
            </button>
            <button type="button" className="klein" title="Diese Seite eins nach hinten" disabled={aktuell >= n} onClick={() => void seiteSofort({ art: 'reihenfolge', seiten: tauschen(n, aktuell, aktuell + 1) })}>
              ↓
            </button>
            <button
              type="button"
              className="klein gefahr"
              title="Diese Seite löschen"
              disabled={n <= 1}
              onClick={() => {
                if (confirm(`Seite ${aktuell} löschen? (Rückgängig im Rathaus möglich)`)) void seiteSofort({ art: 'loeschen', seite: aktuell });
              }}
            >
              🗑
            </button>
          </span>
        )}
      </div>
      <div className="reader-koerper">
        {miniaturen && doc && groesse && (
          <nav className="reader-miniaturen" aria-label="Seiten">
            {Array.from({ length: n }, (_, i) => (
              <button key={i} type="button" className={`reader-mini${aktuell === i + 1 ? ' aktiv' : ''}`} onClick={() => zuSeite(i + 1)} aria-label={`Seite ${i + 1}`}>
                <PdfSeite doc={doc} nr={i + 1} skala={110 / groesse.w} platzhalter={groesse} mini />
                <span>{i + 1}</span>
              </button>
            ))}
          </nav>
        )}
        <div className={`reader-flaeche werkzeug-${werkzeug}${fingerSchreibt ? ' finger-schreibt' : ''}`} ref={flaeche} data-testid="reader-flaeche">
          {!doc && <p className="leise">Lade PDF …</p>}
          {doc &&
            groesse &&
            breite &&
            Array.from({ length: n }, (_, i) => (
              <PdfSeite
                key={i}
                doc={doc}
                nr={i + 1}
                skala={skala}
                platzhalter={groesse}
                viewports={viewports.current}
                eintraege={eintraege}
                werkzeug={werkzeug}
                stiftFarbe={stiftFarbe}
                stiftBreite={stiftBreite}
                fingerSchreibt={fingerSchreibt}
                opHinzu={opHinzu}
                wegnehmen={wegnehmen}
                strich={(an) => {
                  stiftAktiv.current = an;
                  setStrichLaeuft(an);
                }}
                notizFragen={(ok) => setDialog({ titel: 'Notiz', start: '', ok: (t) => (setDialog(null), t.trim() && ok(t)) })}
              />
            ))}
        </div>
        {leisteRechts && <aside className="reader-rechts">{leisteRechts}</aside>}
      </div>
      <AuswahlLeiste auswahl={auswahl} aktionen={aktionen} schliessen={auswahlWeg} />
      {dialog && <EingabeDialog titel={dialog.titel} hinweis={dialog.hinweis} start={dialog.start} ok={dialog.ok} abbrechen={() => setDialog(null)} />}
    </div>
  );
});

function tauschen(n: number, a: number, b: number) {
  const l = Array.from({ length: n }, (_, i) => i + 1);
  [l[a - 1], l[b - 1]] = [l[b - 1]!, l[a - 1]!];
  return l;
}

/** eine Seite: Canvas + Textebene + Überlagerung (Einträge, Stift, Radierer, Notiz); erst gezeichnet, wenn sie in die Nähe kommt */
function PdfSeite({
  doc,
  nr,
  skala,
  platzhalter,
  mini,
  viewports,
  eintraege,
  werkzeug,
  stiftFarbe = '#1c1c1e',
  stiftBreite = 2,
  fingerSchreibt,
  opHinzu,
  wegnehmen,
  strich: strichMelden,
  notizFragen,
}: {
  doc: pdfjs.PDFDocumentProxy;
  nr: number;
  skala: number;
  platzhalter: { w: number; h: number };
  mini?: boolean;
  viewports?: Map<number, pdfjs.PageViewport>;
  eintraege?: Eintrag[];
  werkzeug?: Werkzeug;
  stiftFarbe?: string;
  stiftBreite?: number;
  fingerSchreibt?: boolean;
  opHinzu?: (o: ReaderOp) => void;
  wegnehmen?: (ids: string[]) => void;
  strich?: (an: boolean) => void;
  notizFragen?: (ok: (t: string) => void) => void;
}) {
  const box = useRef<HTMLDivElement>(null);
  const leinwand = useRef<HTMLCanvasElement>(null);
  const textEbene = useRef<HTMLDivElement>(null);
  const [nah, setNah] = useState(false);
  const [vp, setVp] = useState<pdfjs.PageViewport | null>(null);
  // E272: der laufende Strich lebt in Refs und wird direkt ins <path> geschrieben (kein React-Durchlauf je Bewegung)
  const strichPunkte = useRef<Punkt[] | null>(null);
  const strichZeiger = useRef<number | null>(null);
  const strichPfad = useRef<SVGPathElement>(null);
  const tipp = useRef<{ x: number; y: number; t: number; id: number } | null>(null);

  useEffect(() => {
    const el = box.current;
    if (!el) return;
    const io = new IntersectionObserver((e) => e.some((x) => x.isIntersecting) && setNah(true), { rootMargin: mini ? '300px' : '1200px' });
    io.observe(el);
    return () => io.disconnect();
  }, [mini]);

  useEffect(() => {
    if (!nah) return;
    let weg = false;
    let aufgabe: pdfjs.RenderTask | null = null;
    let text: pdfjs.TextLayer | null = null;
    (async () => {
      const seite = await doc.getPage(nr);
      if (weg) return;
      const v = seite.getViewport({ scale: skala });
      const dpr = Math.min(window.devicePixelRatio || 1, mini ? 1 : 3);
      const c = leinwand.current!;
      c.width = Math.floor(v.width * dpr);
      c.height = Math.floor(v.height * dpr);
      c.style.width = `${v.width}px`;
      c.style.height = `${v.height}px`;
      setVp(v);
      viewports?.set(nr, v);
      aufgabe = seite.render({ canvas: c, canvasContext: c.getContext('2d')!, viewport: v, transform: dpr !== 1 ? [dpr, 0, 0, dpr, 0, 0] : undefined });
      await aufgabe.promise.catch(() => undefined);
      if (weg || mini || !textEbene.current) return;
      textEbene.current.replaceChildren();
      text = new pdfjs.TextLayer({ textContentSource: seite.streamTextContent(), container: textEbene.current, viewport: v });
      await text.render().catch(() => undefined);
    })().catch(() => undefined);
    return () => {
      weg = true;
      aufgabe?.cancel();
      text?.cancel();
    };
  }, [nah, doc, nr, skala, mini, viewports]);

  const w = vp?.width ?? platzhalter.w * skala;
  const h = vp?.height ?? platzhalter.h * skala;
  const meine = (eintraege ?? []).filter((e) => 'seite' in e.op && e.op.seite === nr);
  const punktAus = (e: { clientX: number; clientY: number }): Punkt | null => {
    if (!vp || !box.current) return null;
    const b = box.current.getBoundingClientRect();
    return [e.clientX - b.left, e.clientY - b.top];
  };
  const zuPdf = (p: Punkt): Punkt => vp!.convertToPdfPoint(p[0], p[1]) as Punkt;
  const zuVp = (p: Punkt): Punkt => vp!.convertToViewportPoint(p[0], p[1]) as Punkt;
  /** wer zeichnen/radieren darf: Pencil und Maus immer, der Finger nur mit „Finger schreibt“ */
  const darf = (e: React.PointerEvent) => e.pointerType === 'pen' || e.pointerType === 'mouse' || (e.pointerType === 'touch' && !!fingerSchreibt);
  const stiftWerkzeug = werkzeug === 'stift' || werkzeug === 'radierer';

  const radieren = (p: Punkt) => {
    const r = Math.max(10, stiftBreite * skala * 2);
    const ids: string[] = [];
    for (const e of meine) {
      const o = e.op;
      if (o.art === 'freihand') {
        if (o.pfade.some((pf) => naheAmPfad(pf.map(zuVp), p, r + (o.breite ?? 2) * skala))) ids.push(e.id);
      } else if (o.art === 'notiz') {
        const [x, y] = zuVp(o.punkt);
        if (Math.hypot(x + 9 - p[0], y - 9 - p[1]) < r + 10) ids.push(e.id);
      } else if (o.art === 'markieren' || o.art === 'unterstreichen' || o.art === 'durchstreichen') {
        if (o.rechtecke.some((q) => {
          const b = inViewport(vp!, q);
          return p[0] >= b.x - r / 2 && p[0] <= b.x + b.w + r / 2 && p[1] >= b.y - r / 2 && p[1] <= b.y + b.h + r / 2;
        }))
          ids.push(e.id);
      }
    }
    if (ids.length) wegnehmen?.(ids);
  };

  const zeichneLaufend = () => {
    const pf = strichPfad.current;
    if (pf) pf.setAttribute('d', glatterPfad(strichPunkte.current ?? []));
  };
  const strichEnde = (behalten: boolean) => {
    const pts = strichPunkte.current;
    strichPunkte.current = null;
    strichZeiger.current = null;
    zeichneLaufend();
    strichMelden?.(false);
    if (behalten && pts && pts.length >= 2) opHinzu?.({ art: 'freihand', seite: nr, pfade: [ausduennen(pts, 5000).map(zuPdf)], farbe: stiftFarbe, breite: stiftBreite });
    // ein Tippen mit dem Stift = ein Punkt
    else if (behalten && pts && pts.length === 1) {
      const [x, y] = pts[0]!;
      opHinzu?.({ art: 'freihand', seite: nr, pfade: [[zuPdf([x, y]), zuPdf([x + 0.6, y + 0.6])]], farbe: stiftFarbe, breite: stiftBreite });
    }
  };

  return (
    <div
      className={mini ? 'reader-mini-seite' : 'reader-seite'}
      data-seite={mini ? undefined : nr}
      ref={box}
      style={{ width: w, height: h, ['--scale-factor' as string]: skala, ['--total-scale-factor' as string]: skala, ['--scale-round-x' as string]: '1px', ['--scale-round-y' as string]: '1px' }}
    >
      <canvas ref={leinwand} />
      {!mini && <div className="textLayer" ref={textEbene} />}
      {!mini && vp && (
        <svg
          className="reader-ueberlagerung"
          width={w}
          height={h}
          style={{ pointerEvents: stiftWerkzeug || werkzeug === 'notiz' ? 'auto' : 'none' }}
          onPointerDown={(e) => {
            const p = punktAus(e);
            if (!p) return;
            if (stiftWerkzeug) {
              // Finger ohne „Finger schreibt“: nichts tun – die Fläche scrollt (touch-action) und zoomt
              if (!darf(e) || strichZeiger.current !== null) return;
              e.preventDefault();
              try {
                (e.currentTarget as Element).setPointerCapture(e.pointerId);
              } catch {
                /* Zeiger schon weg (oder nachgestellt im Test) */
              }
              strichZeiger.current = e.pointerId;
              strichMelden?.(true);
              if (werkzeug === 'radierer') {
                strichPunkte.current = null;
                radieren(p);
              } else {
                strichPunkte.current = [p];
                zeichneLaufend();
              }
            } else if (werkzeug === 'notiz') tipp.current = { x: e.clientX, y: e.clientY, t: e.timeStamp, id: e.pointerId };
          }}
          onPointerMove={(e) => {
            if (strichZeiger.current !== e.pointerId) return;
            // Pencil liefert bis zu 240 Punkte/s – die zusammengefassten Zwischenpunkte machen den Strich glatt
            const alle = (e.nativeEvent.getCoalescedEvents?.() ?? []) as PointerEvent[];
            const punkte = (alle.length ? alle : [e.nativeEvent]).map((x) => punktAus(x)).filter((x): x is Punkt => !!x);
            if (werkzeug === 'radierer') {
              for (const p of punkte) radieren(p);
              return;
            }
            const l = strichPunkte.current;
            if (!l) return;
            for (const p of punkte) {
              const letzter = l[l.length - 1]!;
              if (Math.abs(p[0] - letzter[0]) + Math.abs(p[1] - letzter[1]) >= 0.4) l.push(p);
            }
            zeichneLaufend();
          }}
          onPointerUp={(e) => {
            if (strichZeiger.current === e.pointerId) {
              if (werkzeug === 'radierer') {
                strichZeiger.current = null;
                strichMelden?.(false);
              } else strichEnde(true);
              return;
            }
            const t = tipp.current;
            tipp.current = null;
            if (werkzeug !== 'notiz' || !t || t.id !== e.pointerId || Math.hypot(e.clientX - t.x, e.clientY - t.y) > 8 || e.timeStamp - t.t > 600) return;
            const p = punktAus(e);
            if (p) notizFragen?.((txt) => opHinzu?.({ art: 'notiz', seite: nr, punkt: zuPdf(p), text: txt }));
          }}
          onPointerCancel={(e) => {
            tipp.current = null;
            if (strichZeiger.current !== e.pointerId) return;
            // Safari bricht ab, wenn es doch scrollt – was bis dahin geschrieben war, bleibt
            if (werkzeug === 'radierer') {
              strichZeiger.current = null;
              strichMelden?.(false);
            } else strichEnde(true);
          }}
        >
          {meine.map(({ id, op: o }) => {
            if (o.art === 'markieren' || o.art === 'unterstreichen' || o.art === 'durchstreichen')
              return o.rechtecke.map((r, j) => {
                const q = inViewport(vp, r);
                if (o.art === 'markieren') return <rect key={`${id}-${j}`} x={q.x} y={q.y} width={q.w} height={q.h} fill={o.farbe ?? '#ffd400'} opacity={0.4} />;
                const y = o.art === 'unterstreichen' ? q.y + q.h - 1 : q.y + q.h / 2;
                return <line key={`${id}-${j}`} x1={q.x} x2={q.x + q.w} y1={y} y2={y} stroke={o.farbe ?? (o.art === 'durchstreichen' ? '#e0281e' : '#1e5ae0')} strokeWidth={1.5} />;
              });
            if (o.art === 'notiz') {
              const [x, y] = zuVp(o.punkt);
              return (
                <text key={id} x={x} y={y} fontSize={18}>
                  📝
                </text>
              );
            }
            if (o.art === 'freihand')
              return o.pfade.map((p, j) => (
                <path key={`${id}-${j}`} className="reader-strich" d={glatterPfad(p.map(zuVp))} fill="none" stroke={o.farbe ?? '#e0281e'} strokeWidth={(o.breite ?? 2) * skala} strokeLinecap="round" strokeLinejoin="round" />
              ));
            if (o.art === 'text_ersetzen' && o.rechteck) {
              const q = inViewport(vp, o.rechteck);
              return <rect key={id} x={q.x} y={q.y} width={q.w} height={q.h} fill="none" stroke="#1e5ae0" strokeDasharray="4 3" />;
            }
            return null;
          })}
          <path ref={strichPfad} className="reader-strich-laufend" d="" fill="none" stroke={stiftFarbe} strokeWidth={stiftBreite * skala} strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      )}
    </div>
  );
}

/** Strich glätten: quadratische Kurven durch die Mittelpunkte (wie GoodNotes – ohne Ecken bei schnellen Bewegungen) */
function glatterPfad(p: Punkt[]): string {
  if (!p.length) return '';
  const f = (n: number) => Math.round(n * 10) / 10;
  if (p.length < 3) return `M${f(p[0]![0])} ${f(p[0]![1])}` + p.slice(1).map((q) => ` L${f(q[0])} ${f(q[1])}`).join('') + (p.length === 1 ? ` l0.01 0` : '');
  let d = `M${f(p[0]![0])} ${f(p[0]![1])}`;
  for (let i = 1; i < p.length - 1; i++) {
    const [x, y] = p[i]!;
    const [nx, ny] = p[i + 1]!;
    d += ` Q${f(x)} ${f(y)} ${f((x + nx) / 2)} ${f((y + ny) / 2)}`;
  }
  const l = p[p.length - 1]!;
  return `${d} L${f(l[0])} ${f(l[1])}`;
}

/** höchstens n Punkte (jeder k-te, Endpunkt bleibt) */
function ausduennen(p: Punkt[], n: number): Punkt[] {
  if (p.length <= n) return p;
  const k = Math.ceil(p.length / n);
  const aus = p.filter((_, i) => i % k === 0);
  if (aus[aus.length - 1] !== p[p.length - 1]) aus.push(p[p.length - 1]!);
  return aus.slice(0, n);
}

/** liegt q näher als r an einer Strecke des Pfads? */
export function naheAmPfad(pf: Punkt[], q: Punkt, r: number): boolean {
  for (let i = 0; i < pf.length; i++) {
    const a = pf[i]!;
    const b = pf[i + 1] ?? a;
    const dx = b[0] - a[0];
    const dy = b[1] - a[1];
    const l2 = dx * dx + dy * dy;
    const t = l2 ? Math.max(0, Math.min(1, ((q[0] - a[0]) * dx + (q[1] - a[1]) * dy) / l2)) : 0;
    if (Math.hypot(a[0] + t * dx - q[0], a[1] + t * dy - q[1]) <= r) return true;
  }
  return false;
}
