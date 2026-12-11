import { useEffect, useMemo, useState } from 'react';
import { useQueries, useQuery } from '@tanstack/react-query';
import type { AtelierFundstueck, AtelierGeholt, AtelierSuche } from '@dorf/shared';
import { api } from '../api';
import { Fenster } from './teile';

/**
 * E292 „Bild hinzufügen“: ein Fenster für alles, was als neue Ebene ins Bild soll –
 * Internet (Openverse, freie CC-Bilder, landet im Vault unter Atelier/bilder/internet/), Sticker (OpenMoji) und eigene Dateien.
 */
export type Einfuegen =
  | { art: 'internet'; geholt: AtelierGeholt; freistellen: boolean }
  | { art: 'sticker'; datei: string; name: string };

interface StickerIndex {
  lizenz: string;
  packs: { id: string; titel: string; bild: string; sticker: [string, string, string, string][] }[];
}

type Reiter = 'internet' | 'sticker' | 'datei';
let letzterReiter: Reiter = 'internet';
let letzteSuche = '';

export function BildHinzufuegenFenster({
  zu,
  einfuegen,
  eigeneDatei,
  freistellenMoeglich,
  arbeitet,
}: {
  zu: () => void;
  einfuegen: (e: Einfuegen) => void;
  eigeneDatei: () => void;
  /** null = geht, sonst der Grund, warum nicht */
  freistellenMoeglich: string | null;
  arbeitet: boolean;
}) {
  const [reiter, setReiter] = useState<Reiter>(letzterReiter);
  useEffect(() => {
    letzterReiter = reiter;
  }, [reiter]);
  return (
    <Fenster titel="Bild hinzufügen" zu={zu}>
      <div className="at-formular at-hinzu" data-testid="at-hinzu">
        <div className="at-reiter" role="tablist" aria-label="Quelle">
          {(
            [
              ['internet', '🌐 Internet'],
              ['sticker', '😀 Sticker'],
              ['datei', '📁 Eigene Datei'],
            ] as const
          ).map(([r, t]) => (
            <button key={r} type="button" role="tab" aria-selected={reiter === r} className={reiter === r ? 'aktiv' : ''} onClick={() => setReiter(r)}>
              {t}
            </button>
          ))}
        </div>
        {reiter === 'internet' && <InternetSuche einfuegen={einfuegen} freistellenMoeglich={freistellenMoeglich} arbeitet={arbeitet} />}
        {reiter === 'sticker' && <Sticker einfuegen={einfuegen} />}
        {reiter === 'datei' && (
          <>
            <p className="at-leise">Ein Bild von diesem Gerät oder aus dem Vault als neue Ebene einfügen.</p>
            <button type="button" className="haupt" onClick={eigeneDatei}>
              📁 Datei wählen …
            </button>
          </>
        )}
      </div>
    </Fenster>
  );
}

function InternetSuche({ einfuegen, freistellenMoeglich, arbeitet }: { einfuegen: (e: Einfuegen) => void; freistellenMoeglich: string | null; arbeitet: boolean }) {
  const [eingabe, setEingabe] = useState(letzteSuche);
  const [frage, setFrage] = useState(letzteSuche);
  const [art, setArt] = useState<'alle' | 'foto' | 'grafik'>('alle');
  const [seiten, setSeiten] = useState(1);
  const [freistellen, setFreistellen] = useState(!freistellenMoeglich);
  const [holt, setHolt] = useState<string | null>(null);
  const [fehler, setFehler] = useState<string | null>(null);
  useEffect(() => {
    letzteSuche = frage;
  }, [frage]);

  // jede Seite eine eigene Abfrage – „Mehr laden“ hängt an, ohne Früheres neu zu holen (Openverse zählt jeden Abruf)
  const ergebnisse = useQueries({
    queries: Array.from({ length: seiten }, (_, i) => i + 1).map((s) => ({
      queryKey: ['atelier', 'internet', frage, art, s],
      queryFn: () => api<AtelierSuche>(`/api/atelier/internet/suche?${new URLSearchParams({ q: frage, art, seite: String(s) })}`),
      enabled: !!frage.trim(),
      staleTime: 30 * 60_000,
      retry: false,
    })),
  });
  const treffer = ergebnisse.flatMap((e) => e.data?.treffer ?? []);
  const erste = ergebnisse[0]?.data;
  const laedt = ergebnisse.some((e) => e.isFetching);
  const suchFehler = ergebnisse.find((e) => e.error)?.error as Error | undefined;

  const holen = async (t: AtelierFundstueck) => {
    if (holt || arbeitet) return;
    setHolt(t.id);
    setFehler(null);
    try {
      const geholt = await api<AtelierGeholt>('/api/atelier/internet/holen', { body: { id: t.id } });
      einfuegen({ art: 'internet', geholt, freistellen: freistellen && !freistellenMoeglich });
    } catch (e) {
      setFehler((e as Error).message);
    } finally {
      setHolt(null);
    }
  };

  return (
    <>
      <form
        className="at-zeile at-suche"
        onSubmit={(e) => {
          e.preventDefault();
          setSeiten(1);
          setFrage(eingabe.trim());
        }}
      >
        <input type="search" aria-label="Bilder im Internet suchen" placeholder="z. B. skateboard, dog, tree …" value={eingabe} onChange={(e) => setEingabe(e.target.value)} autoFocus />
        <select aria-label="Art" value={art} onChange={(e) => (setArt(e.target.value as typeof art), setSeiten(1))}>
          <option value="alle">Alle</option>
          <option value="foto">Fotos</option>
          <option value="grafik">Grafiken</option>
        </select>
        <button type="submit" className="haupt">
          Suchen
        </button>
      </form>
      <label className="at-haken" title={freistellenMoeglich ?? undefined}>
        <input type="checkbox" checked={freistellen && !freistellenMoeglich} disabled={!!freistellenMoeglich} onChange={(e) => setFreistellen(e.target.checked)} /> Hintergrund gleich entfernen (KI)
      </label>
      {!frage && <p className="at-leise">Freie Bilder (Creative Commons) über Openverse. Englische Begriffe finden am meisten. Das gewählte Bild wird im Vault gespeichert (Atelier/bilder/internet/, mit Lizenz-Notiz) und kommt als neue Ebene ins Bild.</p>}
      {suchFehler && <p className="at-fehler">{suchFehler.message}</p>}
      {fehler && <p className="at-fehler">{fehler}</p>}
      {erste && !treffer.length && !laedt && <p className="at-leise">Nichts gefunden – vielleicht mit einem englischen Begriff?</p>}
      <ul className="at-funde" data-testid="at-funde">
        {treffer.map((t) => (
          <li key={t.id}>
            <button type="button" onClick={() => void holen(t)} disabled={!!holt || arbeitet} title={`${t.titel}${t.urheber ? ` – ${t.urheber}` : ''} · ${t.lizenz}`} aria-label={`${t.titel} einfügen`}>
              <img
                src={`/api/atelier/internet/vorschau/${t.id}`}
                alt=""
                loading="lazy"
                decoding="async"
                // E295: keine Vorschau (Openverse/Quelle antwortet nicht) → Titel statt kaputtem Bild-Symbol
                onError={(e) => e.currentTarget.parentElement?.classList.add('ohne-vorschau')}
              />
              <span className="at-fund-titel">{t.titel}</span>
              {holt === t.id && <span className="at-kreisel" />}
              <span className="at-fund-lizenz">{t.lizenz}</span>
            </button>
          </li>
        ))}
      </ul>
      {laedt && <p className="at-leise">Suche …</p>}
      {erste && seiten < Math.min(erste.seiten, 12) && !laedt && treffer.length > 0 && (
        <button type="button" onClick={() => setSeiten(seiten + 1)}>
          Mehr laden
        </button>
      )}
      {erste && treffer.length > 0 && (
        <p className="at-leise">
          {erste.gesamt.toLocaleString('de-DE')} Treffer · Klick fügt das Bild ein · Urheber und Lizenz stehen in der Notiz neben dem Bild – bei CC BY gehört die Nennung dazu, wenn du es weitergibst.
        </p>
      )}
    </>
  );
}

function Sticker({ einfuegen }: { einfuegen: (e: Einfuegen) => void }) {
  const index = useQuery({
    queryKey: ['atelier', 'sticker'],
    queryFn: async () => {
      const r = await fetch('/sticker/index.json', { credentials: 'same-origin' });
      if (!r.ok) throw new Error('Die Sticker fehlen in diesem Build.');
      return (await r.json()) as StickerIndex;
    },
    staleTime: Infinity,
  });
  const [pack, setPack] = useState('smileys-emotion');
  const [q, setQ] = useState('');
  const liste = useMemo(() => {
    const ps = index.data?.packs ?? [];
    const s = q.trim().toLowerCase();
    if (!s) return (ps.find((p) => p.id === pack) ?? ps[0])?.sticker ?? [];
    return ps.flatMap((p) => p.sticker).filter(([, zeichen, name, tags]) => zeichen === s || name.toLowerCase().includes(s) || tags.toLowerCase().includes(s)).slice(0, 300);
  }, [index.data, pack, q]);
  if (index.error) return <p className="at-fehler">{(index.error as Error).message}</p>;
  return (
    <>
      <input type="search" aria-label="Sticker suchen" placeholder="Sticker suchen (englisch, z. B. star, cat, heart) …" value={q} onChange={(e) => setQ(e.target.value)} />
      {!q.trim() && (
        <div className="at-packs" role="tablist" aria-label="Sticker-Pack">
          {index.data?.packs.map((p) => (
            <button key={p.id} type="button" role="tab" aria-selected={pack === p.id} className={pack === p.id ? 'aktiv' : ''} onClick={() => setPack(p.id)} title={`${p.titel} (${p.sticker.length})`}>
              <img src={`/sticker/${p.bild}.svg`} alt="" /> {p.titel}
            </button>
          ))}
        </div>
      )}
      <ul className="at-sticker" data-testid="at-sticker">
        {liste.map(([datei, zeichen, name]) => (
          <li key={datei}>
            <button type="button" title={name} aria-label={`Sticker ${name}`} onClick={() => einfuegen({ art: 'sticker', datei, name: name || zeichen })}>
              <img src={`/sticker/${datei}.svg`} alt="" loading="lazy" decoding="async" />
            </button>
          </li>
        ))}
        {index.isPending && <li className="at-leise">Lade …</li>}
        {index.data && !liste.length && <li className="at-leise">Kein Sticker gefunden.</li>}
      </ul>
      <p className="at-leise">Sticker: OpenMoji (CC BY-SA 4.0, openmoji.org).</p>
    </>
  );
}

/** Sticker (SVG) als Bild in fester Größe – mit width/height im SVG, sonst zeichnet Safari es nicht */
export async function stickerLaden(datei: string, kante = 512): Promise<HTMLCanvasElement> {
  if (!/^[0-9A-F-]+$/.test(datei)) throw new Error('Unbekannter Sticker.');
  const r = await fetch(`/sticker/${datei}.svg`, { credentials: 'same-origin' });
  if (!r.ok) throw new Error('Sticker nicht gefunden.');
  const svg = (await r.text()).replace(/<svg\b/, `<svg width="${kante}" height="${kante}"`);
  const url = URL.createObjectURL(new Blob([svg], { type: 'image/svg+xml' }));
  try {
    const img = new Image();
    img.decoding = 'async';
    await new Promise<void>((ok, nein) => {
      img.onload = () => ok();
      img.onerror = () => nein(new Error('Sticker ließ sich nicht laden.'));
      img.src = url;
    });
    const c = document.createElement('canvas');
    c.width = kante;
    c.height = kante;
    c.getContext('2d')!.drawImage(img, 0, 0, kante, kante);
    return c;
  } finally {
    URL.revokeObjectURL(url);
  }
}
