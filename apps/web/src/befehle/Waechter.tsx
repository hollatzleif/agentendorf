// E261: EIN Wächter für alle Tastenkürzel, Maustasten (Mitte, Zurück, Vor) und das Mausrad mit Zusatztaste.
// Ersetzt die festen Kürzel von E138 (Tastenkuerzel.tsx) und Strg+K der Palette; die Schutzregeln bleiben:
// beim Tippen nur Kürzel mit Strg/⌘/Alt, in offenen Fenstern nur Palette/Hilfe. Ein offener Bereich (Reader, Chat,
// Atelier) hat Vorrang vor „überall“.
import { useEffect, useMemo, useRef, useState } from 'react';
import { linkKlick } from '../router';
import { Ikon } from '../apple/Ikon';
import { ausfuehren, titelVon, useBelegung, wirksameKarte, type Bereich } from './befehle';
import { anzeigen, ausMaus, ausRad, ausTaste, hatZusatz } from './kuerzel';

const tippt = (z: EventTarget | null) => {
  const e = z as HTMLElement | null;
  // E197: im Editor und im Terminal des Codehauses wird immer getippt (xterm/Monaco haben eigene Eingabe-Elemente)
  return !!e && (e.isContentEditable || ['INPUT', 'TEXTAREA', 'SELECT'].includes(e.tagName) || !!e.closest?.('.ce-monaco, .ce-terminal'));
};
// nur echte Fenster zählen (nicht die eigene Hilfe, nicht die kleinen Karten im Dorf)
const MODAL = 'dialog[open], [aria-modal="true"], .fenster-hintergrund:not(:has(.tasten-hilfe))';
const dialogOffen = () => !!document.querySelector(MODAL);
const IMMER = new Set(['palette', 'hilfe']);

/** welche Bereiche gerade sichtbar sind (versteckte Tabs zählen nicht) */
function aktiveBereiche(): Set<Bereich> {
  const s = new Set<Bereich>(['global']);
  for (const el of document.querySelectorAll<HTMLElement>('[data-bereich]')) if (el.getClientRects().length) s.add(el.dataset.bereich as Bereich);
  return s;
}

export function Waechter() {
  const abw = useBelegung();
  const karte = useMemo(() => wirksameKarte(abw), [abw]);
  const [hilfe, setHilfe] = useState(false);
  const puffer = useRef<{ schritte: string[]; zeit: number }>({ schritte: [], zeit: 0 });
  const rad = useRef(0);
  const mausGenommen = useRef(false);

  useEffect(() => {
    const h = () => setHilfe((x) => !x);
    window.addEventListener('dorf:tasten-hilfe', h);
    return () => window.removeEventListener('dorf:tasten-hilfe', h);
  }, []);

  useEffect(() => {
    /** findet den Befehl zu einem Kürzel (Bereich mit Vorrang); null = nichts */
    const finden = (k: string): string | null => {
      const l = karte.get(k);
      if (!l?.length) return null;
      const b = aktiveBereiche();
      const eigen = l.find((x) => x.bereich !== 'global' && b.has(x.bereich));
      if (eigen) return eigen.id;
      // im Atelier sind einzelne Buchstaben Werkzeuge – dort gelten nur globale Kürzel mit Zusatztaste
      if (b.has('atelier') && !hatZusatz(k)) return null;
      return l.find((x) => x.bereich === 'global')?.id ?? null;
    };
    const anfang = (k: string) => {
      for (const key of karte.keys()) if (key.startsWith(`${k} `)) return true;
      return false;
    };
    const erlaubt = (id: string, k: string, ziel: EventTarget | null) => {
      if (IMMER.has(id)) return true;
      if (dialogOffen()) return false;
      if (tippt(ziel) && !hatZusatz(k)) return false;
      return true;
    };

    const taste = (e: KeyboardEvent) => {
      if (e.defaultPrevented) return;
      const schritt = ausTaste(e);
      if (!schritt) return;
      if (schritt === 'Escape') {
        puffer.current.schritte = [];
        return setHilfe(false);
      }
      const p = puffer.current;
      const folge = p.schritte.length && Date.now() - p.zeit < 1500 ? [...p.schritte, schritt].join(' ') : null;
      for (const k of folge ? [folge, schritt] : [schritt]) {
        const id = finden(k);
        if (id && erlaubt(id, k, e.target)) {
          e.preventDefault();
          p.schritte = [];
          if (id !== 'hilfe') setHilfe(false);
          ausfuehren(id);
          return;
        }
        if (anfang(k) && !(tippt(e.target) && !hatZusatz(k)) && !dialogOffen()) {
          // Anfang einer Folge („g“) – merken, nichts tun
          p.schritte = k.split(' ');
          p.zeit = Date.now();
          return;
        }
      }
      p.schritte = [];
    };

    const mausRunter = (e: MouseEvent) => {
      mausGenommen.current = false;
      const k = ausMaus(e);
      if (!k) return;
      // Mittelklick auf Links öffnet Tabs (E257) – bleibt so
      if (e.button === 1 && (e.target as HTMLElement | null)?.closest?.('a[href]')) return;
      const id = finden(k);
      if (!id || dialogOffen()) return;
      e.preventDefault();
      mausGenommen.current = true;
      ausfuehren(id);
    };
    // Zurück/Vor des Browsers kommt beim Loslassen – nur unterdrücken, wenn wir die Taste belegt haben
    const mausHoch = (e: MouseEvent) => {
      if (mausGenommen.current && ausMaus(e)) e.preventDefault();
    };
    const radDreh = (e: WheelEvent) => {
      const k = ausRad(e);
      if (!k) return;
      const id = finden(k);
      if (!id || dialogOffen()) return;
      e.preventDefault(); // z. B. Strg+Rad zoomt sonst die Seite
      if (Date.now() - rad.current < 180) return;
      rad.current = Date.now();
      ausfuehren(id);
    };
    window.addEventListener('keydown', taste);
    window.addEventListener('mousedown', mausRunter, true);
    window.addEventListener('mouseup', mausHoch, true);
    window.addEventListener('auxclick', mausHoch, true);
    window.addEventListener('wheel', radDreh, { passive: false });
    return () => {
      window.removeEventListener('keydown', taste);
      window.removeEventListener('mousedown', mausRunter, true);
      window.removeEventListener('mouseup', mausHoch, true);
      window.removeEventListener('auxclick', mausHoch, true);
      window.removeEventListener('wheel', radDreh);
    };
  }, [karte]);

  if (!hilfe) return null;
  const zeilen = [...karte.entries()].flatMap(([k, l]) => l.map((x) => ({ k, id: x.id, bereich: x.bereich })));
  const nachBefehl = new Map<string, { k: string[]; bereich: Bereich }>();
  for (const z of zeilen) nachBefehl.set(z.id, { k: [...(nachBefehl.get(z.id)?.k ?? []), z.k], bereich: z.bereich });
  return (
    <div className="fenster-hintergrund" onClick={() => setHilfe(false)}>
      <div className="karte tasten-hilfe" role="dialog" aria-label="Tastenkürzel" onClick={(e) => e.stopPropagation()}>
        <h2>
          <Ikon e="⌨️" /> Tastenkürzel
        </h2>
        <dl>
          {[...nachBefehl.entries()]
            .sort((a, b) => (a[1].bereich === b[1].bereich ? titelVon(a[0]).localeCompare(titelVon(b[0]), 'de') : a[1].bereich === 'global' ? -1 : 1))
            .map(([id, { k, bereich }]) => (
              <div key={id} className="tasten-zeile">
                <dt>
                  {k.map((x) => (
                    <kbd key={x}>{anzeigen(x)}</kbd>
                  ))}
                </dt>
                <dd>
                  {titelVon(id)}
                  {bereich !== 'global' && <span className="leise"> · {bereich === 'reader' ? 'im Reader' : bereich === 'chat' ? 'im Chat' : bereich === 'schach' ? 'im Spielbericht' : 'im Atelier'}</span>}
                </dd>
              </div>
            ))}
        </dl>
        <p className="leise">
          Alles umbelegen (auch Maustasten):{' '}
          <a href="/einstellungen?bereich=tasten" onClick={(e) => (setHilfe(false), linkKlick(e))}>
            Einstellungen → Tastenkürzel
          </a>
        </p>
        <button type="button" onClick={() => setHilfe(false)}>
          Schließen
        </button>
      </div>
    </div>
  );
}
