// E259: Reader (/lesen?pfad=…&seite=…) – Dokumente wie in Acrobat: Vollbild, Werkzeuge, markieren, Text ändern,
// Stellen markieren und den Bibliothekar fragen (E260). PDF über pdf.js mit Textebene, Word über die Umwandlung,
// Markdown/Text im Editor der Bibliothek.
import { useCallback, useEffect, useRef, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import type { LiveEreignis, ReaderInfo } from '@dorf/shared';
import { api, ApiFehler, rohUrl } from '../api';
import { bibliothekUrl, linkKlick, useOrt } from '../router';
import { useLiveEreignis } from '../live';
import { useTabAktiv } from '../tabs/tabs';
import { ablegen, AblegenKnopf } from '../ablage/Ablage';
import { TextAnsicht, UmgewandeltAnsicht } from '../seiten/Bibliothek';
import { AuswahlLeiste, EingabeDialog, standardAktionen, useDomAuswahl, type AuswahlAktion } from './AuswahlLeiste';
import { FARBEN, PdfReader, type PdfSteuerung, type Werkzeug } from './PdfReader';
import { useDesign } from '../apple/design';
import { Symbol } from '../apple/Ikon';
import './reader.css';

export function ReaderSeite() {
  const { suche } = useOrt();
  const pfad = suche.get('pfad') ?? '';
  const startSeite = Number(suche.get('seite')) || undefined;
  const qc = useQueryClient();
  const aktiv = useTabAktiv();
  const info = useQuery({ queryKey: ['reader-info', pfad], queryFn: () => api<ReaderInfo>(`/api/reader/info?pfad=${encodeURIComponent(pfad)}`), enabled: !!pfad, retry: false });
  const wurzel = useRef<HTMLDivElement>(null);
  const pdf = useRef<PdfSteuerung>(null);
  const [vollbild, setVollbild] = useState(false);
  const [werkzeug, setWerkzeug] = useState<Werkzeug>('auswahl');
  const apple = useDesign() === 'apple';
  const [farbe, setFarbe] = useState(FARBEN[0]!);
  const [meldung, setMeldung] = useState('');
  const [offen, setOffen] = useState(0);
  const [seite, setSeite] = useState<[number, number] | null>(null);

  const name = pfad.split('/').pop() ?? pfad;
  const ablegenText = useCallback((text: string) => void ablegen({ art: 'text', text, quelle: pfad }), [pfad]);
  const beiSeite = useCallback((s: number, n: number) => setSeite([s, n]), []);

  useLiveEreignis(
    useCallback(
      (e: LiveEreignis) => {
        if (e.typ === 'vault.geaendert' && e.pfad === pfad) void qc.invalidateQueries({ queryKey: ['reader-info', pfad] });
      },
      [pfad, qc],
    ),
  );

  useEffect(() => {
    const f = () => setVollbild(document.fullscreenElement === wurzel.current);
    document.addEventListener('fullscreenchange', f);
    return () => document.removeEventListener('fullscreenchange', f);
  }, []);
  const vollbildUmschalten = useCallback(() => {
    if (document.fullscreenElement) void document.exitFullscreen();
    else if (wurzel.current?.requestFullscreen) void wurzel.current.requestFullscreen().catch(() => setVollbild((v) => !v));
    // ohne Fullscreen-API (iPhone): nur die App-Ränder ausblenden
    else setVollbild((v) => !v);
  }, []);

  // E261: Tasten kommen über das Register (Einstellungen → Tastenkürzel) als dorf:befehl – nur im sichtbaren Tab
  useEffect(() => {
    if (!aktiv) return;
    const auswahlAktion: Record<string, string> = { 'reader.markieren': 'markieren', 'reader.unterstreichen': 'unterstreichen', 'reader.bibliothekar': 'fragen', 'reader.aendern-lassen': 'aendern-lassen', 'reader.ablegen': 'ablegen' };
    const f = (e: Event) => {
      const id = (e as CustomEvent<string>).detail;
      const p = pdf.current;
      if (id === 'reader.vollbild') vollbildUmschalten();
      else if (id === 'reader.groesser') p?.zoom(1.2);
      else if (id === 'reader.kleiner') p?.zoom(1 / 1.2);
      else if (id === 'reader.breite') p?.zoom('breite');
      else if (id === 'reader.speichern') p?.speichern();
      else if (id === 'reader.suche') p?.sucheFokus();
      else if (id === 'reader.auswahl') setWerkzeug('auswahl');
      else if (id === 'reader.stift') setWerkzeug('stift');
      else if (id === 'reader.notiz') setWerkzeug('notiz');
      else if (id === 'reader.seite-vor') p?.blaettern(1);
      else if (id === 'reader.seite-zurueck') p?.blaettern(-1);
      else if (auswahlAktion[id]) window.dispatchEvent(new CustomEvent('dorf:auswahl-aktion', { detail: auswahlAktion[id] }));
    };
    window.addEventListener('dorf:befehl', f);
    return () => window.removeEventListener('dorf:befehl', f);
  }, [aktiv, vollbildUmschalten]);

  useEffect(() => {
    if (!meldung) return;
    const t = window.setTimeout(() => setMeldung(''), 9000);
    return () => window.clearTimeout(t);
  }, [meldung]);

  if (!pfad) return <p className="karte">Kein Dokument gewählt – öffne eines aus der Bibliothek.</p>;
  if (info.isPending) return <p className="leise">Lade …</p>;
  if (info.error || !info.data) return <p className="karte">{info.error instanceof ApiFehler ? info.error.message : 'Dieses Dokument gibt es nicht.'}</p>;
  const d = info.data;

  return (
    <div className={`reader${vollbild ? ' vollbild' : ''}`} ref={wurzel} data-testid="reader" data-bereich="reader">
      <header className="reader-kopf">
        <a className="knopf klein" href={bibliothekUrl(pfad)} onClick={linkKlick} title="In der Bibliothek zeigen" aria-label="Zur Bibliothek">
          ←
        </a>
        <strong className="reader-name" title={pfad}>
          {name}
          {offen > 0 && <span className="reader-ungespeichert"> • {offen} offen</span>}
        </strong>
        {seite && d.art === 'pdf' && (
          <span className="leise reader-kopf-seite">
            S. {seite[0]}/{seite[1]}
          </span>
        )}
        {d.art === 'pdf' && (
          <span className="reader-werkzeuge" role="toolbar" aria-label="Werkzeuge">
            <span className="reader-werkzeug-gruppe a-segmente">
              {(
                [
                  ['auswahl', '𝐈', 'textcursor', 'Text auswählen (H)'],
                  ['stift', '✒️', 'feder', 'Stift (P)'],
                  ['notiz', '📝', 'karteikarte', 'Notiz setzen (N)'],
                ] as const
              ).map(([w, s, sym, t]) => (
                <button key={w} type="button" className={`klein reader-werkzeug${werkzeug === w ? ' aktiv' : ''}`} aria-pressed={werkzeug === w} title={t} aria-label={t} onClick={() => setWerkzeug(w)}>
                  {apple ? <Symbol name={sym} /> : s}
                </button>
              ))}
            </span>
            <span className="reader-farben">
              {FARBEN.map((f) => (
                <button key={f} type="button" className={`reader-farbe${farbe === f ? ' aktiv' : ''}`} style={{ background: f }} aria-label={`Farbe ${f}`} aria-pressed={farbe === f} onClick={() => setFarbe(f)} />
              ))}
            </span>
          </span>
        )}
        <span className="reader-kopf-rechts">
          <AblegenKnopf was={{ art: 'datei', pfad }} klasse="klein" text="📋" titel="Dokument in die Zwischenablage" />
          <a className="knopf klein" href={rohUrl(pfad, true)} title="Herunterladen" aria-label="Herunterladen">
            ⬇
          </a>
          <button type="button" className="klein" onClick={vollbildUmschalten} title="Vollbild (F)" aria-label={vollbild ? 'Vollbild beenden' : 'Vollbild'} data-testid="reader-vollbild">
            {vollbild ? '⤡' : '⤢'}
          </button>
        </span>
      </header>
      {meldung && (
        <p className="reader-meldung" role="status">
          {meldung}
        </p>
      )}
      {d.art === 'pdf' ? (
        <PdfReader
          ref={pdf}
          info={d}
          startSeite={startSeite}
          werkzeug={werkzeug}
          farbe={farbe}
          ablegen={ablegenText}
          meldung={setMeldung}
          beiOffen={setOffen}
          beiSeite={beiSeite}
          geaendert={() => void qc.invalidateQueries({ queryKey: ['reader-info', pfad] })}
        />
      ) : d.art === 'docx' ? (
        <WordReader info={d} meldung={setMeldung} ablegen={ablegenText} />
      ) : d.art === 'text' ? (
        <MitAuswahl pfad={pfad} ablegen={ablegenText}>
          <TextAnsicht pfad={pfad} />
        </MitAuswahl>
      ) : d.art === 'bild' ? (
        <BildReader pfad={pfad} />
      ) : (
        <MitAuswahl pfad={pfad} ablegen={ablegenText}>
          <UmgewandeltAnsicht pfad={pfad} />
        </MitAuswahl>
      )}
    </div>
  );
}

/** Text/Vorschau mit der Auswahl-Leiste (Bibliothekar, Ablegen, Kopieren) */
function MitAuswahl({ pfad, ablegen: ab, extra = [], children }: { pfad: string; ablegen: (t: string) => void; extra?: AuswahlAktion[]; children: React.ReactNode }) {
  const bereich = useRef<HTMLDivElement>(null);
  const [auswahl, weg] = useDomAuswahl(bereich);
  return (
    <div className="reader-text" ref={bereich}>
      {children}
      <AuswahlLeiste auswahl={auswahl} aktionen={[...extra, ...standardAktionen(pfad, ab)]} schliessen={weg} />
    </div>
  );
}

function WordReader({ info, meldung, ablegen: ab }: { info: ReaderInfo; meldung: (t: string) => void; ablegen: (t: string) => void }) {
  const qc = useQueryClient();
  const [dialog, setDialog] = useState<null | string>(null);
  const aendern = async (alt: string, neu: string) => {
    try {
      const r = await api<{ hinweise: string[]; konflikt?: string }>('/api/reader/aendern', { body: { pfad: info.pfad, basisVersion: info.version ?? undefined, operationen: [{ art: 'text_ersetzen', alt, neu }] } });
      meldung(r.konflikt ? `Konfliktkopie: ${r.konflikt}` : `Geändert – „Rückgängig“ im Rathaus.${r.hinweise.length ? ` ${r.hinweise.join(' ')}` : ''}`);
      await qc.invalidateQueries({ queryKey: ['vorschau', info.pfad] });
      await qc.invalidateQueries({ queryKey: ['reader-info', info.pfad] });
    } catch (e) {
      meldung(e instanceof ApiFehler ? e.message : String(e));
    }
  };
  const extra: AuswahlAktion[] = info.aenderbar ? [{ id: 'text', titel: 'Text ändern', symbol: '✏️', tun: (a) => setDialog(a.text.replace(/\s+/g, ' ').trim()) }] : [];
  return (
    <>
      {!info.aenderbar && <p className="leise">{info.rechenraum ? 'Diese Datei ist zu groß zum Ändern.' : 'Word-Dateien lassen sich ohne Rechenraum nur lesen.'}</p>}
      <MitAuswahl pfad={info.pfad} ablegen={ab} extra={extra}>
        <UmgewandeltAnsicht pfad={info.pfad} />
      </MitAuswahl>
      {dialog !== null && (
        <EingabeDialog
          titel="Text ändern"
          hinweis="Die Formatierung des Absatzes bleibt."
          start={dialog}
          ok={(neu) => {
            const alt = dialog;
            setDialog(null);
            if (neu !== alt) void aendern(alt, neu);
          }}
          abbrechen={() => setDialog(null)}
        />
      )}
    </>
  );
}

function BildReader({ pfad }: { pfad: string }) {
  const [zoom, setZoom] = useState(1);
  return (
    <div className="reader-bild">
      <p className="knopfreihe">
        <button type="button" className="klein" onClick={() => setZoom((z) => Math.max(0.1, z / 1.25))} aria-label="Verkleinern">
          −
        </button>
        <button type="button" className="klein" onClick={() => setZoom(1)}>
          {Math.round(zoom * 100)} %
        </button>
        <button type="button" className="klein" onClick={() => setZoom((z) => Math.min(10, z * 1.25))} aria-label="Vergrößern">
          +
        </button>
        <a className="knopf klein" href={`/atelier?pfad=${encodeURIComponent(pfad)}`} onClick={linkKlick}>
          🎨 Im Atelier bearbeiten
        </a>
      </p>
      <div className="reader-flaeche">
        <img src={rohUrl(pfad)} alt={pfad} style={{ width: `${zoom * 100}%`, maxWidth: 'none' }} />
      </div>
    </div>
  );
}
