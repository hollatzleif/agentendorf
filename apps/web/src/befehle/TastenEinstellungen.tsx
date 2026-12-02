// E261: Einstellungen → Tastenkürzel. Jeder Befehl (Seiten, Gebäude × Reiter, Aktionen, Kirchturm, Tabs, Reader, Chat,
// Atelier …) bekommt bis zu drei Kürzel – Tasten, Folgen („G H“), Maustasten (Mitte/Zurück/Vor) und das Mausrad mit
// Zusatztaste. Konflikte und Kombinationen, die der Browser für sich behält, werden angezeigt.
import { useEffect, useMemo, useRef, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { BROWSER_BEHAELT, MAX_KUERZEL_JE_BEFEHL, kuerzelPruefen, type AktionInfo, type Gebaeude, type Tastenbelegung } from '@dorf/shared';
import { api, ApiFehler } from '../api';
import { reiterFuer } from '../seiten/Gebaeude';
import { alleBefehle, geraetSetzen, standardVon, useGeraet, useServerBelegung, type Befehl } from './befehle';
import { anzeigen, ausMaus, ausRad, ausTaste } from './kuerzel';

const gleich = (a: string[], b: string[]) => a.length === b.length && a.every((x, i) => x === b[i]);
const BEREICH_TEXT: Record<string, string> = { global: 'überall', reader: 'im Reader', chat: 'im Chat', atelier: 'im Atelier' };

export function TastenEinstellungen() {
  const qc = useQueryClient();
  const server = useServerBelegung();
  const geraet = useGeraet();
  const gebaeude = useQuery({ queryKey: ['gebaeude'], queryFn: () => api<Gebaeude[]>('/api/gebaeude') });
  const aktionen = useQuery({ queryKey: ['aktionen', 'alle'], queryFn: () => api<AktionInfo[]>('/api/aktionen') });
  const [suche, setSuche] = useState('');
  const [nurBelegt, setNurBelegt] = useState(false);
  const [aufnahme, setAufnahme] = useState<string | null>(null);
  const [meldung, setMeldung] = useState('');
  const datei = useRef<HTMLInputElement>(null);

  const abw: Tastenbelegung = geraet.aktiv ? geraet.belegung : (server.data ?? {});
  const befehle = useMemo(() => alleBefehle({ gebaeude: gebaeude.data ?? [], reiter: reiterFuer, aktionen: aktionen.data ?? [] }), [gebaeude.data, aktionen.data]);
  const wirksam = (id: string) => abw[id] ?? standardVon(id);
  // Kürzel → Befehle (für Konflikte)
  const belegt = useMemo(() => {
    const m = new Map<string, Befehl[]>();
    for (const b of befehle) for (const k of abw[b.id] ?? standardVon(b.id)) m.set(k, [...(m.get(k) ?? []), b]);
    return m;
  }, [befehle, abw]);

  const speichern = async (neu: Tastenbelegung) => {
    setMeldung('');
    if (geraet.aktiv) return geraetSetzen({ aktiv: true, belegung: neu });
    try {
      const r = await api<Tastenbelegung>('/api/tastenkuerzel', { methode: 'PUT', body: neu });
      qc.setQueryData(['tastenkuerzel'], r);
    } catch (e) {
      setMeldung(e instanceof ApiFehler ? e.message : String(e));
    }
  };
  const setzen = (id: string, liste: string[]) => {
    const neu = { ...abw };
    if (gleich(liste, standardVon(id))) delete neu[id];
    else neu[id] = liste;
    void speichern(neu);
  };

  // Aufnehmen: nächste Taste (auch Folge innerhalb von 0,9 s), Maustaste oder Rad mit Zusatztaste
  useEffect(() => {
    if (!aufnahme) return;
    let schritte: string[] = [];
    let t: number | undefined;
    const fertig = (k: string) => {
      window.clearTimeout(t);
      setAufnahme(null);
      const f = kuerzelPruefen(k);
      if (f) return setMeldung(f);
      const alt = wirksam(aufnahme);
      if (alt.includes(k)) return;
      setzen(aufnahme, [...alt, k].slice(-MAX_KUERZEL_JE_BEFEHL));
    };
    const halt = (e: Event) => {
      e.preventDefault();
      e.stopImmediatePropagation();
    };
    const taste = (e: KeyboardEvent) => {
      halt(e);
      if (e.key === 'Escape' && !schritte.length) return setAufnahme(null);
      const s = ausTaste(e);
      if (!s) return;
      schritte.push(s);
      window.clearTimeout(t);
      if (schritte.length >= 3) return fertig(schritte.join(' '));
      t = window.setTimeout(() => fertig(schritte.join(' ')), 900);
    };
    const maus = (e: MouseEvent) => {
      const k = ausMaus(e);
      if (!k || schritte.length) return;
      halt(e);
      fertig(k);
    };
    const mausHoch = (e: MouseEvent) => ausMaus(e) && halt(e);
    const rad = (e: WheelEvent) => {
      const k = ausRad(e);
      if (!k || schritte.length) return;
      halt(e);
      fertig(k);
    };
    window.addEventListener('keydown', taste, true);
    window.addEventListener('mousedown', maus, true);
    window.addEventListener('mouseup', mausHoch, true);
    window.addEventListener('auxclick', mausHoch, true);
    window.addEventListener('wheel', rad, { capture: true, passive: false });
    return () => {
      window.clearTimeout(t);
      window.removeEventListener('keydown', taste, true);
      window.removeEventListener('mousedown', maus, true);
      window.removeEventListener('mouseup', mausHoch, true);
      window.removeEventListener('auxclick', mausHoch, true);
      window.removeEventListener('wheel', rad, true);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [aufnahme]);

  const q = suche.trim().toLowerCase();
  const sichtbar = befehle.filter((b) => (!q || `${b.titel} ${b.gruppe} ${wirksam(b.id).map(anzeigen).join(' ')}`.toLowerCase().includes(q)) && (!nurBelegt || wirksam(b.id).length));
  const gruppen = new Map<string, Befehl[]>();
  for (const b of sichtbar) gruppen.set(b.gruppe, [...(gruppen.get(b.gruppe) ?? []), b]);
  const geaendert = Object.keys(abw).length;

  const exportieren = () => {
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([JSON.stringify(abw, null, 2)], { type: 'application/json' }));
    a.download = 'tastenkuerzel.json';
    a.click();
    URL.revokeObjectURL(a.href);
  };
  const importieren = async (f: File) => {
    try {
      const j = JSON.parse(await f.text()) as Tastenbelegung;
      if (!j || typeof j !== 'object' || Array.isArray(j)) throw new Error('Keine Belegung.');
      for (const [id, l] of Object.entries(j)) {
        if (!Array.isArray(l)) throw new Error(`${id}: keine Liste`);
        for (const k of l) {
          const fe = kuerzelPruefen(k);
          if (fe) throw new Error(`${id}: ${k} – ${fe}`);
        }
      }
      await speichern(j);
      setMeldung(`Importiert: ${Object.keys(j).length} Befehle.`);
    } catch (e) {
      setMeldung(`Import nicht möglich: ${(e as Error).message}`);
    }
  };

  return (
    <div className="karte tasten-einstellungen" id="tasten" data-testid="tasten-einstellungen">
      <h2>⌨️ Tastenkürzel</h2>
      <p className="leise">
        {befehle.length} Befehle. Klick auf <strong>+</strong> und drück die Taste(n) – auch Folgen wie <kbd>G</kbd> <kbd>H</kbd>, die Maus-Seitentasten, das Mausrad-Klicken oder das Rad mit <kbd>Strg</kbd>/<kbd>Alt</kbd>. <kbd>?</kbd> zeigt
        jederzeit die Übersicht.
      </p>
      <div className="tasten-leiste">
        <input type="search" placeholder="Befehl oder Taste suchen …" value={suche} onChange={(e) => setSuche(e.target.value)} aria-label="Befehl suchen" />
        <label className="tasten-schalter">
          <input type="checkbox" checked={nurBelegt} onChange={(e) => setNurBelegt(e.target.checked)} /> nur belegte
        </label>
        <label className="tasten-schalter" title="Eigene Belegung nur auf diesem Gerät (z. B. Laptop ohne Maus-Seitentasten)">
          <input type="checkbox" checked={geraet.aktiv} onChange={(e) => geraetSetzen({ aktiv: e.target.checked, belegung: e.target.checked ? { ...(server.data ?? {}) } : {} })} /> nur auf diesem Gerät
        </label>
        <button type="button" className="klein" disabled={!geaendert} onClick={() => confirm('Alle Tastenkürzel auf den Standard zurücksetzen?') && void speichern({})}>
          Alles auf Standard
        </button>
        <button type="button" className="klein" onClick={exportieren}>
          Exportieren
        </button>
        <button type="button" className="klein" onClick={() => datei.current?.click()}>
          Importieren
        </button>
        <input ref={datei} type="file" accept="application/json,.json" hidden onChange={(e) => e.target.files?.[0] && void importieren(e.target.files[0])} />
      </div>
      {meldung && (
        <p className="fehler" role="status">
          {meldung}
        </p>
      )}
      {aufnahme && (
        <p className="tasten-aufnahme" role="status" data-testid="tasten-aufnahme">
          🎙️ Drück jetzt die Taste(n), eine Maus-Seitentaste oder dreh das Rad mit Strg/Alt … <span className="leise">(Esc bricht ab)</span>
        </p>
      )}
      {[...gruppen.entries()].map(([gruppe, l]) => (
        <details key={gruppe} className="tasten-gruppe" open={!!q || nurBelegt || gruppe === 'Allgemein'}>
          <summary>
            {gruppe} <span className="leise">({l.length})</span>
          </summary>
          <ul>
            {l.map((b) => {
              const k = wirksam(b.id);
              const anders = !!abw[b.id];
              return (
                <li key={b.id} className="tasten-befehl" data-befehl={b.id}>
                  <span className="tasten-titel">
                    {b.titel}
                    {b.bereich !== 'global' && <span className="leise"> · {BEREICH_TEXT[b.bereich]}</span>}
                  </span>
                  <span className="tasten-chips">
                    {k.map((x) => {
                      const andere = (belegt.get(x) ?? []).filter((o) => o.id !== b.id && o.bereich === b.bereich);
                      return (
                        <span key={x} className={`tasten-chip${andere.length ? ' konflikt' : ''}`} title={andere.length ? `Auch belegt: ${andere.map((o) => o.titel).join(', ')}` : undefined}>
                          <kbd>{anzeigen(x)}</kbd>
                          {andere.length > 0 && <span className="tasten-warn">⚠ auch: {andere[0]!.titel}</span>}
                          {BROWSER_BEHAELT.has(x) && <span className="tasten-warn">⚠ der Browser behält es (im Programm geht es)</span>}
                          <button type="button" aria-label={`${anzeigen(x)} entfernen`} onClick={() => setzen(b.id, k.filter((y) => y !== x))}>
                            ×
                          </button>
                        </span>
                      );
                    })}
                    {k.length < MAX_KUERZEL_JE_BEFEHL && (
                      <button type="button" className={`tasten-neu${aufnahme === b.id ? ' aktiv' : ''}`} aria-label={`Kürzel für ${b.titel} aufnehmen`} onClick={() => setAufnahme(aufnahme === b.id ? null : b.id)}>
                        {aufnahme === b.id ? '…' : '+'}
                      </button>
                    )}
                    {anders && (
                      <button type="button" className="tasten-neu" title="Zurück auf Standard" aria-label={`${b.titel}: zurück auf Standard`} onClick={() => setzen(b.id, standardVon(b.id))}>
                        ↺
                      </button>
                    )}
                  </span>
                </li>
              );
            })}
          </ul>
        </details>
      ))}
      {!sichtbar.length && <p className="leise">Nichts gefunden.</p>}
    </div>
  );
}
