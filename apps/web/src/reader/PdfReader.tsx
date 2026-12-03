// E259: PDF im Reader – pdf.js mit Textebene (auswählbar), Miniaturen, Zoom, Suche, Werkzeuge wie in Acrobat.
// Änderungen sammeln sich als „offen“ (sichtbar als Überlagerung) und gehen mit „Speichern“ in EINEM Auftrag an
// /api/reader/aendern (Rechenraum, PyMuPDF). Seiten drehen/löschen/verschieben wird sofort gespeichert.
// Koordinaten: pdf.js convertToPdfPoint (PDF-Nutzerraum) – der Rechenraum rechnet mit page.transformation_matrix um.
import { useCallback, useEffect, useImperativeHandle, useMemo, useRef, useState, forwardRef, type ReactNode } from 'react';
import * as pdfjs from 'pdfjs-dist';
import workerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url';
import type { ReaderInfo } from '@dorf/shared';
import { api, ApiFehler, rohUrl } from '../api';
import { AuswahlLeiste, EingabeDialog, standardAktionen, useDomAuswahl, type Auswahl, type AuswahlAktion } from './AuswahlLeiste';

pdfjs.GlobalWorkerOptions.workerSrc = workerUrl;

type Rechteck = [number, number, number, number];
type Punkt = [number, number];
export type ReaderOp =
  | { art: 'markieren'; seite: number; rechtecke: Rechteck[]; farbe?: string; notiz?: string }
  | { art: 'unterstreichen'; seite: number; rechtecke: Rechteck[]; farbe?: string }
  | { art: 'durchstreichen'; seite: number; rechtecke: Rechteck[]; farbe?: string }
  | { art: 'notiz'; seite: number; punkt: Punkt; text: string }
  | { art: 'freihand'; seite: number; pfade: Punkt[][]; farbe?: string; breite?: number }
  | { art: 'drehen'; seite: number; grad: 90 | 180 | 270 }
  | { art: 'loeschen'; seite: number }
  | { art: 'reihenfolge'; seiten: number[] }
  | { art: 'text_ersetzen'; seite?: number; alt: string; neu: string; rechteck?: Rechteck };

export type Werkzeug = 'auswahl' | 'stift' | 'notiz';
export const FARBEN = ['#ffd400', '#7ee081', '#6cc5ff', '#ff8ac2', '#ff6b4a'];
const OP_NAME: Record<ReaderOp['art'], string> = {
  markieren: 'Markierung',
  unterstreichen: 'Unterstreichung',
  durchstreichen: 'Durchgestrichen',
  notiz: 'Notiz',
  freihand: 'Freihand',
  drehen: 'Drehen',
  loeschen: 'Seite löschen',
  reihenfolge: 'Reihenfolge',
  text_ersetzen: 'Text geändert',
};

export interface PdfSteuerung {
  zoom: (f: number | 'breite') => void;
  zuSeite: (n: number) => void;
  blaettern: (d: 1 | -1) => void;
  sucheFokus: () => void;
  speichern: () => void;
}

interface Props {
  info: ReaderInfo;
  /** Seite beim Öffnen */
  startSeite?: number;
  werkzeug: Werkzeug;
  farbe: string;
  ablegen: (text: string) => void;
  meldung: (t: string) => void;
  /** offene Änderungen (für Kopf und „Verlassen?“-Warnung) */
  beiOffen: (n: number) => void;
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

export const PdfReader = forwardRef<PdfSteuerung, Props>(function PdfReader({ info, startSeite, werkzeug, farbe, ablegen, meldung, beiOffen, beiSeite, geaendert, leisteRechts }, ref) {
  const [doc, setDoc] = useState<pdfjs.PDFDocumentProxy | null>(null);
  const [fehler, setFehler] = useState('');
  const [groesse, setGroesse] = useState<{ w: number; h: number } | null>(null); // erste Seite, Skala 1
  const [zoom, setZoom] = useState<number | 'breite'>('breite');
  const [breite, setBreite] = useState<number | null>(null); // erst gemessen zeichnen – sonst zweimal (Auswahl ginge verloren)
  const [ops, setOps] = useState<ReaderOp[]>([]);
  const [miniaturen, setMiniaturen] = useState(() => window.innerWidth > 900);
  const [aktuell, setAktuell] = useState(1);
  const [suche, setSuche] = useState('');
  const [treffer, setTreffer] = useState<number[] | null>(null);
  const [dialog, setDialog] = useState<null | { titel: string; hinweis?: string; start: string; ok: (t: string) => void }>(null);
  const [speichert, setSpeichert] = useState(false);
  const [version, setVersion] = useState(info.version);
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

  // äußere Version ändert sich (Live: jemand anderes hat gespeichert) → nur ohne offene Änderungen neu laden
  useEffect(() => {
    if (info.version && info.version !== version) {
      if (ops.length) meldung('Die Datei wurde woanders geändert – speichern legt deine Änderungen als Konfliktkopie daneben.');
      else setVersion(info.version);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [info.version]);

  useEffect(() => beiOffen(ops.length), [ops.length, beiOffen]);

  // Breite der Fläche
  useEffect(() => {
    const f = flaeche.current;
    if (!f) return;
    // kleine Änderungen (Scrollleiste taucht auf) zeichnen nicht neu
    const ro = new ResizeObserver(() => {
      const b = Math.max(240, Math.min(f.clientWidth - 32, 1400));
      setBreite((alt) => (alt !== null && Math.abs(alt - b) < 40 ? alt : b));
    });
    ro.observe(f);
    return () => ro.disconnect();
  }, [doc]);

  const skala = groesse && breite ? (zoom === 'breite' ? Math.min(breite / groesse.w, 2.2) : zoom) : 1;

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
    el?.scrollIntoView({ block: 'start' });
  }, []);

  // aktuelle Seite aus dem Scrollstand
  useEffect(() => {
    const f = flaeche.current;
    if (!f || !doc) return;
    const pruefen = () => {
      const mitte = f.getBoundingClientRect().top + f.clientHeight / 3;
      let beste = 1;
      for (const el of f.querySelectorAll<HTMLElement>('.reader-seite')) {
        if (el.getBoundingClientRect().top <= mitte) beste = Number(el.dataset.seite);
        else break;
      }
      setAktuell(beste);
    };
    pruefen();
    f.addEventListener('scroll', pruefen, { passive: true });
    return () => f.removeEventListener('scroll', pruefen);
  }, [doc, skala]);
  useEffect(() => {
    if (doc) beiSeite(aktuell, doc.numPages);
  }, [aktuell, doc, beiSeite]);

  const opHinzu = useCallback((o: ReaderOp) => setOps((l) => [...l, o]), []);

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

  const speichern = useCallback(async () => {
    if (!ops.length || speichert) return;
    setSpeichert(true);
    try {
      const r = await api<{ version: string; hinweise: string[]; konflikt?: string; archiv: string }>('/api/reader/aendern', { body: { pfad: info.pfad, basisVersion: version ?? undefined, operationen: ops } });
      setOps([]);
      if (r.konflikt) meldung(`Die Datei wurde inzwischen geändert – deine Fassung liegt als Konfliktkopie daneben: ${r.konflikt}`);
      else {
        meldung(`Gespeichert (${ops.length} ${ops.length === 1 ? 'Änderung' : 'Änderungen'}) – „Rückgängig“ im Rathaus.${r.hinweise.length ? ` Hinweis: ${r.hinweise.join(' ')}` : ''}`);
        setVersion(r.version);
      }
      geaendert();
    } catch (e) {
      meldung(e instanceof ApiFehler ? e.message : String(e));
    } finally {
      setSpeichert(false);
    }
  }, [ops, speichert, info.pfad, version, meldung, geaendert]);

  /** Seitenänderungen sofort (die Seitenzahlen offener Anmerkungen würden sonst verrutschen) */
  const seiteSofort = useCallback(
    async (op: ReaderOp) => {
      if (ops.length) return meldung('Erst die offenen Änderungen speichern oder verwerfen.');
      try {
        const r = await api<{ version: string; konflikt?: string }>('/api/reader/aendern', { body: { pfad: info.pfad, basisVersion: version ?? undefined, operationen: [op] } });
        if (r.konflikt) meldung(`Konfliktkopie: ${r.konflikt}`);
        else setVersion(r.version);
        geaendert();
      } catch (e) {
        meldung(e instanceof ApiFehler ? e.message : String(e));
      }
    },
    [ops.length, info.pfad, version, meldung, geaendert],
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
      speichern: () => void speichern(),
    }),
    [skala, zuSeite, speichern, doc, aktuell],
  );

  // Verlassen mit offenen Änderungen
  useEffect(() => {
    if (!ops.length) return;
    const warnen = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener('beforeunload', warnen);
    return () => window.removeEventListener('beforeunload', warnen);
  }, [ops.length]);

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
        <button type="button" className="klein" onClick={() => setZoom('breite')} aria-label="Seitenbreite" title="Seitenbreite">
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
        <div className={`reader-flaeche werkzeug-${werkzeug}`} ref={flaeche} data-testid="reader-flaeche">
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
                ops={ops}
                werkzeug={werkzeug}
                farbe={farbe}
                opHinzu={opHinzu}
                notizFragen={(ok) => setDialog({ titel: 'Notiz', start: '', ok: (t) => (setDialog(null), t.trim() && ok(t)) })}
              />
            ))}
        </div>
        {(ops.length > 0 || leisteRechts) && (
          <aside className="reader-rechts">
            {ops.length > 0 && (
              <div className="reader-offen karte" data-testid="reader-offen">
                <strong>
                  {ops.length} offene {ops.length === 1 ? 'Änderung' : 'Änderungen'}
                </strong>
                <ul>
                  {ops.map((o, i) => (
                    <li key={i}>
                      <button type="button" className="klein" onClick={() => 'seite' in o && o.seite && zuSeite(o.seite)}>
                        {OP_NAME[o.art]}
                        {'seite' in o && o.seite ? ` · S. ${o.seite}` : ''}
                        {o.art === 'text_ersetzen' ? ` · „${o.neu.slice(0, 30)}“` : ''}
                      </button>
                      <button type="button" className="klein" aria-label="Diese Änderung verwerfen" onClick={() => setOps((l) => l.filter((_, j) => j !== i))}>
                        ×
                      </button>
                    </li>
                  ))}
                </ul>
                <div className="knopfreihe">
                  <button type="button" className="klein" onClick={() => setOps([])}>
                    Alle verwerfen
                  </button>
                  <button type="button" className="klein haupt" onClick={() => void speichern()} disabled={speichert} data-testid="reader-speichern">
                    {speichert ? 'Speichere …' : 'Speichern'}
                  </button>
                </div>
              </div>
            )}
            {leisteRechts}
          </aside>
        )}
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

/** eine Seite: Canvas + Textebene + Überlagerung (offene Änderungen, Stift, Notiz); erst gezeichnet, wenn sie in die Nähe kommt */
function PdfSeite({
  doc,
  nr,
  skala,
  platzhalter,
  mini,
  viewports,
  ops,
  werkzeug,
  farbe,
  opHinzu,
  notizFragen,
}: {
  doc: pdfjs.PDFDocumentProxy;
  nr: number;
  skala: number;
  platzhalter: { w: number; h: number };
  mini?: boolean;
  viewports?: Map<number, pdfjs.PageViewport>;
  ops?: ReaderOp[];
  werkzeug?: Werkzeug;
  farbe?: string;
  opHinzu?: (o: ReaderOp) => void;
  notizFragen?: (ok: (t: string) => void) => void;
}) {
  const box = useRef<HTMLDivElement>(null);
  const leinwand = useRef<HTMLCanvasElement>(null);
  const textEbene = useRef<HTMLDivElement>(null);
  const [nah, setNah] = useState(false);
  const [vp, setVp] = useState<pdfjs.PageViewport | null>(null);
  const [strich, setStrich] = useState<Punkt[] | null>(null);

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
  const meine = (ops ?? []).filter((o) => 'seite' in o && o.seite === nr);
  const punktAus = (e: React.PointerEvent): Punkt | null => {
    if (!vp || !box.current) return null;
    const b = box.current.getBoundingClientRect();
    return [e.clientX - b.left, e.clientY - b.top];
  };
  const zuPdf = (p: Punkt): Punkt => vp!.convertToPdfPoint(p[0], p[1]) as Punkt;
  const zuVp = (p: Punkt): Punkt => vp!.convertToViewportPoint(p[0], p[1]) as Punkt;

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
          style={{ pointerEvents: werkzeug === 'stift' || werkzeug === 'notiz' ? 'auto' : 'none' }}
          onPointerDown={(e) => {
            const p = punktAus(e);
            if (!p) return;
            if (werkzeug === 'stift') {
              (e.target as Element).setPointerCapture?.(e.pointerId);
              setStrich([p]);
            } else if (werkzeug === 'notiz') notizFragen?.((t) => opHinzu?.({ art: 'notiz', seite: nr, punkt: zuPdf(p), text: t }));
          }}
          onPointerMove={(e) => {
            if (!strich) return;
            const p = punktAus(e);
            if (p) setStrich((s) => (s ? [...s, p] : s));
          }}
          onPointerUp={() => {
            if (strich && strich.length >= 2) opHinzu?.({ art: 'freihand', seite: nr, pfade: [strich.slice(0, 5000).map(zuPdf)], farbe, breite: 2 });
            setStrich(null);
          }}
        >
          {meine.map((o, i) => {
            if (o.art === 'markieren' || o.art === 'unterstreichen' || o.art === 'durchstreichen')
              return o.rechtecke.map((r, j) => {
                const q = inViewport(vp, r);
                if (o.art === 'markieren') return <rect key={`${i}-${j}`} x={q.x} y={q.y} width={q.w} height={q.h} fill={o.farbe ?? '#ffd400'} opacity={0.4} />;
                const y = o.art === 'unterstreichen' ? q.y + q.h - 1 : q.y + q.h / 2;
                return <line key={`${i}-${j}`} x1={q.x} x2={q.x + q.w} y1={y} y2={y} stroke={o.farbe ?? (o.art === 'durchstreichen' ? '#e0281e' : '#1e5ae0')} strokeWidth={1.5} />;
              });
            if (o.art === 'notiz') {
              const [x, y] = zuVp(o.punkt);
              return (
                <text key={i} x={x} y={y} fontSize={18}>
                  📝
                </text>
              );
            }
            if (o.art === 'freihand') return o.pfade.map((p, j) => <polyline key={`${i}-${j}`} points={p.map(zuVp).map((x) => x.join(',')).join(' ')} fill="none" stroke={o.farbe ?? '#e0281e'} strokeWidth={(o.breite ?? 2) * skala} strokeLinecap="round" strokeLinejoin="round" />);
            if (o.art === 'text_ersetzen' && o.rechteck) {
              const q = inViewport(vp, o.rechteck);
              return <rect key={i} x={q.x} y={q.y} width={q.w} height={q.h} fill="none" stroke="#1e5ae0" strokeDasharray="4 3" />;
            }
            return null;
          })}
          {strich && <polyline points={strich.map((p) => p.join(',')).join(' ')} fill="none" stroke={farbe} strokeWidth={2 * skala} strokeLinecap="round" />}
        </svg>
      )}
    </div>
  );
}
