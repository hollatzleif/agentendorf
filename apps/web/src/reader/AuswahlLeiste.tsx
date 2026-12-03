// E259/E260: Mini-Leiste an einer Textauswahl (Reader, Bibliothek, Chat-Dateien) – „Bibliothekar fragen“, „Ändern lassen“,
// Markieren, Notiz, Ablegen … Die Aktionen bestimmt der Aufrufer; die Leiste selbst kennt nur Auswahl und Position.
import { useEffect, useRef, useState, type RefObject } from 'react';
import { createPortal } from 'react-dom';

export interface Auswahl {
  text: string;
  /** Lage der Auswahl auf dem Bildschirm (für die Leiste) */
  rect: { left: number; top: number; bottom: number; right: number };
  seite?: number;
}

export interface AuswahlAktion {
  id: string;
  titel: string;
  symbol: string;
  tun: (a: Auswahl) => void;
  /** erst hinter „›“ (wie das Bearbeiten-Menü von iOS) – Kürzel wirken trotzdem */
  mehr?: true;
}

/** Auswahl im DOM innerhalb von `bereich` beobachten (auch in CodeMirror, das eine echte DOM-Auswahl hält) */
export function useDomAuswahl(bereich: RefObject<HTMLElement | null>, aktiv = true): [Auswahl | null, () => void] {
  const [a, setA] = useState<Auswahl | null>(null);
  useEffect(() => {
    if (!aktiv) return;
    let t: number | undefined;
    const pruefen = () => {
      const s = window.getSelection();
      const b = bereich.current;
      if (!s || s.isCollapsed || !s.rangeCount || !b) return setA(null);
      const r = s.getRangeAt(0);
      if (!b.contains(r.commonAncestorContainer)) return setA(null);
      const text = s.toString();
      if (!text.trim()) return setA(null);
      const box = r.getBoundingClientRect();
      const seitenEl = (r.startContainer instanceof Element ? r.startContainer : r.startContainer.parentElement)?.closest('[data-seite]');
      const seite = seitenEl ? Number(seitenEl.getAttribute('data-seite')) : undefined;
      setA({ text, rect: { left: box.left, top: box.top, bottom: box.bottom, right: box.right }, ...(seite ? { seite } : {}) });
    };
    const spaeter = () => {
      window.clearTimeout(t);
      t = window.setTimeout(pruefen, 180);
    };
    document.addEventListener('selectionchange', spaeter);
    window.addEventListener('scroll', spaeter, true);
    return () => {
      window.clearTimeout(t);
      document.removeEventListener('selectionchange', spaeter);
      window.removeEventListener('scroll', spaeter, true);
    };
  }, [bereich, aktiv]);
  return [a, () => setA(null)];
}

export function AuswahlLeiste({ auswahl, aktionen, schliessen }: { auswahl: Auswahl | null; aktionen: AuswahlAktion[]; schliessen: () => void }) {
  const leiste = useRef<HTMLDivElement>(null);
  const [breite, setBreite] = useState(0);
  const [zweite, setZweite] = useState(false);
  useEffect(() => setZweite(false), [auswahl?.text]);
  useEffect(() => setBreite(leiste.current?.offsetWidth ?? 0), [auswahl, aktionen.length, zweite]);
  // E261: Kürzel für Aktionen an der Auswahl (Reader: M, U, B …)
  useEffect(() => {
    if (!auswahl) return;
    const f = (e: Event) => {
      const a = aktionen.find((x) => x.id === (e as CustomEvent<string>).detail);
      if (a) {
        a.tun(auswahl);
        schliessen();
      }
    };
    window.addEventListener('dorf:auswahl-aktion', f);
    return () => window.removeEventListener('dorf:auswahl-aktion', f);
  }, [auswahl, aktionen, schliessen]);
  useEffect(() => {
    if (!auswahl) return;
    const k = (e: KeyboardEvent) => e.key === 'Escape' && schliessen();
    window.addEventListener('keydown', k);
    return () => window.removeEventListener('keydown', k);
  }, [auswahl, schliessen]);
  if (!auswahl || !aktionen.length) return null;
  const oben = auswahl.rect.top > 64;
  const mitte = (auswahl.rect.left + auswahl.rect.right) / 2;
  const left = Math.max(8, Math.min(window.innerWidth - breite - 8, mitte - breite / 2));
  const top = Math.max(8, Math.min(window.innerHeight - 56, oben ? auswahl.rect.top - 48 : auswahl.rect.bottom + 8));
  // in den Vollbild-Bereich hängen, sonst wäre die Leiste dort unsichtbar
  const ziel = (document.fullscreenElement as HTMLElement | null) ?? document.body;
  return createPortal(
    <div className="auswahl-leiste" role="toolbar" aria-label="Zur Auswahl" ref={leiste} style={{ left, top }} data-testid="auswahl-leiste">
      {zweite && (
        <button type="button" className="auswahl-blaettern" onMouseDown={(e) => e.preventDefault()} onClick={() => setZweite(false)} aria-label="Zurück" title="Zurück">
          ‹
        </button>
      )}
      {aktionen
        .filter((x) => !!x.mehr === zweite)
        .map((x) => (
          <button
            key={x.id}
            type="button"
            // Auswahl behalten: nicht fokussieren
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => {
              x.tun(auswahl);
              schliessen();
            }}
            title={x.titel}
            data-aktion={x.id}
          >
            <span className="auswahl-symbol" aria-hidden>
              {x.symbol}
            </span>
            <span className="auswahl-titel">{x.titel}</span>
          </button>
        ))}
      {!zweite && aktionen.some((x) => x.mehr) && (
        <button type="button" className="auswahl-blaettern" onMouseDown={(e) => e.preventDefault()} onClick={() => setZweite(true)} aria-label="Weitere" title="Weitere" data-testid="auswahl-weitere">
          ›
        </button>
      )}
    </div>,
    ziel,
  );
}

/** Bibliothekar öffnen (E260) – das Fenster hängt global in der App und hört auf dieses Ereignis */
export interface BibliothekarAnfrage {
  pfad: string;
  auswahl: string;
  seite?: number;
  modus: 'fragen' | 'aendern';
}
export function bibliothekarOeffnen(a: BibliothekarAnfrage) {
  window.dispatchEvent(new CustomEvent<BibliothekarAnfrage>('dorf:bibliothekar', { detail: a }));
}

/** Standard-Aktionen für eine Auswahl in einer Vault-Datei */
export function standardAktionen(pfad: string, ablegenFn: (text: string) => void): AuswahlAktion[] {
  return [
    { id: 'fragen', titel: 'Bibliothekar fragen', symbol: '💬', tun: (a) => bibliothekarOeffnen({ pfad, auswahl: a.text, ...(a.seite ? { seite: a.seite } : {}), modus: 'fragen' }) },
    { id: 'aendern-lassen', titel: 'Ändern lassen', symbol: '✨', tun: (a) => bibliothekarOeffnen({ pfad, auswahl: a.text, ...(a.seite ? { seite: a.seite } : {}), modus: 'aendern' }) },
    { id: 'ablegen', titel: 'Ablegen', symbol: '📋', tun: (a) => ablegenFn(a.text), mehr: true },
    {
      id: 'kopieren',
      titel: 'Kopieren',
      symbol: '⧉',
      tun: (a) => {
        void navigator.clipboard?.writeText(a.text).catch(() => undefined);
      },
    },
  ];
}

/** kleines Eingabefenster (statt prompt – geht auch im Vollbild und am Handy) */
export function EingabeDialog({ titel, hinweis, start = '', mehrzeilig = true, ok, abbrechen }: { titel: string; hinweis?: string; start?: string; mehrzeilig?: boolean; ok: (t: string) => void; abbrechen: () => void }) {
  const [t, setT] = useState(start);
  const feld = useRef<HTMLTextAreaElement & HTMLInputElement>(null);
  useEffect(() => {
    feld.current?.focus();
    feld.current?.select();
  }, []);
  const ziel = (document.fullscreenElement as HTMLElement | null) ?? document.body;
  return createPortal(
    <div className="eingabe-hintergrund" onMouseDown={abbrechen}>
      <form
        className="eingabe-dialog karte"
        role="dialog"
        aria-modal="true"
        aria-label={titel}
        onMouseDown={(e) => e.stopPropagation()}
        onSubmit={(e) => {
          e.preventDefault();
          ok(t);
        }}
        onKeyDown={(e) => {
          if (e.key === 'Escape') abbrechen();
          if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) ok(t);
        }}
      >
        <strong>{titel}</strong>
        {hinweis && <p className="leise">{hinweis}</p>}
        {mehrzeilig ? <textarea ref={feld} rows={4} value={t} onChange={(e) => setT(e.target.value)} /> : <input ref={feld} value={t} onChange={(e) => setT(e.target.value)} />}
        <div className="knopfreihe">
          <button type="button" className="klein" onClick={abbrechen}>
            Abbrechen
          </button>
          <button type="submit" className="klein haupt">
            OK
          </button>
        </div>
      </form>
    </div>,
    ziel,
  );
}
