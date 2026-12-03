// E258: Zwischenablage – Chats, Dateien, Ordner und Textstellen sammeln und woanders anhängen.
// Knopf mit Zähler in der Kopfleiste → schlankes Panel von rechts; Ablegen-Knöpfe an Chat, Datei, Textauswahl; im Chat/Schreibtisch
// „Aus Ablage“ oder Karten aus dem Panel hineinziehen (MIME text/x-dorf-ablage).
import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import type { AblageEintrag } from '@dorf/shared';
import { api, ApiFehler } from '../api';
import { bibliothekUrl, linkKlick } from '../router';
import { Em, Unsichtbar } from '../apple/wissen-teile';
import { useDesign } from '../apple/design';

export const ABLAGE_MIME = 'text/x-dorf-ablage';
const SYMBOL: Record<AblageEintrag['art'], string> = { datei: '📄', ordner: '📁', chat: '💬', text: '❝' };

export function useAblage() {
  return useQuery({ queryKey: ['ablage'], queryFn: () => api<AblageEintrag[]>('/api/ablage') });
}

export type Ablegbar = { art: 'datei'; pfad: string } | { art: 'ordner'; pfad: string } | { art: 'chat'; chatId: string } | { art: 'text'; text: string; quelle?: string };

/** ablegen + kurze Meldung (Ereignis „dorf:meldung“ – die App zeigt es an) */
export async function ablegen(e: Ablegbar) {
  try {
    const r = await api<AblageEintrag>('/api/ablage', { body: e });
    window.dispatchEvent(new CustomEvent('dorf:meldung', { detail: `📋 „${r.titel}“ liegt in der Ablage` }));
    return r;
  } catch (x) {
    window.dispatchEvent(new CustomEvent('dorf:meldung', { detail: x instanceof ApiFehler ? x.message : String(x) }));
    return null;
  }
}

/** Ziehen: Einträge als JSON im eigenen MIME-Typ */
export function ablageAusZiehen(dt: DataTransfer): AblageEintrag[] {
  try {
    const roh = dt.getData(ABLAGE_MIME);
    if (!roh) return [];
    const l = JSON.parse(roh) as AblageEintrag[];
    return Array.isArray(l) ? l.filter((x) => typeof x?.id === 'string') : [];
  } catch {
    return [];
  }
}
export const istAblageZiehen = (dt: DataTransfer) => Array.from(dt.types).includes(ABLAGE_MIME);

/** Einträge → Anhänge (Vault-Pfade) + Zitate (Text) für eine Nachricht */
export function ablageZuNachricht(text: string, eintraege: AblageEintrag[]) {
  const pfade = eintraege.filter((e) => e.art !== 'text' && e.pfad).map((e) => e.pfad!);
  const zitate = eintraege.filter((e) => e.art === 'text' && e.text);
  const mitZitaten = zitate.length ? `${text}${text.trim() ? '\n\n' : ''}${zitate.map((z) => `> ${z.text!.split('\n').join('\n> ')}${z.quelle ? `\n> — ${z.quelle}` : ''}`).join('\n\n')}` : text;
  return { text: mitZitaten, pfade };
}

/** kleiner Knopf „📋 Ablegen“ */
export function AblegenKnopf({ was, klasse = 'knopf klein', text = '📋 Ablegen', titel = 'In die Zwischenablage legen' }: { was: Ablegbar; klasse?: string; text?: string; titel?: string }) {
  const [fertig, setFertig] = useState(false);
  return (
    <button
      type="button"
      className={klasse}
      title={titel}
      aria-label={titel}
      data-testid="ablegen"
      onClick={async () => {
        if (await ablegen(was)) {
          setFertig(true);
          window.setTimeout(() => setFertig(false), 1500);
        }
      }}
    >
      {fertig ? '✓ Abgelegt' : text}
    </button>
  );
}

/** Knopf mit Zähler in der Kopfleiste (Dorf `.status`, Apple `.a-kopf-rechts`) */
export function AblageKnopf({ klasse = '', kinder }: { klasse?: string; kinder?: React.ReactNode }) {
  const a = useAblage();
  const [offen, setOffen] = useState(false);
  const n = a.data?.length ?? 0;
  useEffect(() => {
    const auf = () => setOffen(true);
    window.addEventListener('dorf:ablage-oeffnen', auf);
    return () => window.removeEventListener('dorf:ablage-oeffnen', auf);
  }, []);
  return (
    <>
      <button
        type="button"
        className={`ablage-knopf ${klasse}`}
        aria-label={`Zwischenablage (${n})`}
        title="Zwischenablage"
        data-testid="ablage-knopf"
        onClick={() => setOffen((x) => !x)}
        onDragOver={(e) => {
          // Dateien/Text auf den Knopf ziehen öffnet das Panel
          if (!istAblageZiehen(e.dataTransfer)) setOffen(true);
        }}
      >
        {kinder ?? <Em e="📋" />}
        {n > 0 && <span className="ablage-zahl">{n}</span>}
      </button>
      {/* an <body>: in der Apple-Glas-Kopfleiste (backdrop-filter) würde fixed sonst an der Leiste kleben */}
      {offen && createPortal(<AblagePanel schliessen={() => setOffen(false)} />, document.body)}
    </>
  );
}

function alter(zeit: number) {
  const m = Math.round((Date.now() - zeit) / 60_000);
  if (m < 1) return 'gerade eben';
  if (m < 60) return `vor ${m} min`;
  const h = Math.round(m / 60);
  if (h < 24) return `vor ${h} h`;
  return new Date(zeit).toLocaleDateString('de-AT', { day: '2-digit', month: '2-digit' });
}

export function AblagePanel({ schliessen }: { schliessen: () => void }) {
  const a = useAblage();
  const qc = useQueryClient();
  const [ziehenUeber, setZiehenUeber] = useState(false);
  const [fehler, setFehler] = useState('');
  const panel = useRef<HTMLElement>(null);
  useEffect(() => {
    const k = (e: KeyboardEvent) => e.key === 'Escape' && schliessen();
    window.addEventListener('keydown', k);
    panel.current?.focus();
    return () => window.removeEventListener('keydown', k);
  }, [schliessen]);
  const entfernen = async (id: string) => {
    await api(`/api/ablage/${id}`, { methode: 'DELETE' }).catch((e: Error) => setFehler(e.message));
    await qc.invalidateQueries({ queryKey: ['ablage'] });
  };
  const l = a.data ?? [];
  return (
    <aside
      ref={panel}
      tabIndex={-1}
      className={`ablage-panel${ziehenUeber ? ' ziehen' : ''}`}
      role="dialog"
      aria-label="Zwischenablage"
      onDragOver={(e) => {
        if (!istAblageZiehen(e.dataTransfer)) {
          e.preventDefault();
          setZiehenUeber(true);
        }
      }}
      onDragLeave={(e) => {
        if (e.currentTarget === e.target) setZiehenUeber(false);
      }}
      onDrop={(e) => {
        setZiehenUeber(false);
        if (istAblageZiehen(e.dataTransfer)) return;
        e.preventDefault();
        // Text (z. B. markierte Stelle) oder ein interner Link (Bibliothek-/Chat-Link) hineinziehen
        const uri = e.dataTransfer.getData('text/uri-list') || '';
        const text = e.dataTransfer.getData('text/plain');
        const u = (() => {
          try {
            return new URL(uri || text, location.origin);
          } catch {
            return null;
          }
        })();
        if (u && u.origin === location.origin && u.pathname.startsWith('/chats/')) void ablegen({ art: 'chat', chatId: decodeURIComponent(u.pathname.slice(7)) });
        else if (u && u.origin === location.origin && (u.pathname === '/bibliothek' || u.pathname === '/lesen') && u.searchParams.get('pfad')) void ablegen({ art: 'datei', pfad: u.searchParams.get('pfad')! });
        else if (text.trim()) void ablegen({ art: 'text', text: text.trim() });
      }}
    >
      <header className="ablage-kopf">
        <strong>
          <Em e="📋" /> Zwischenablage
        </strong>
        <span className="leise">{l.length ? `${l.length} ${l.length === 1 ? 'Eintrag' : 'Einträge'}` : ''}</span>
        {l.length > 0 && (
          <button type="button" className="ablage-leeren" onClick={() => void api('/api/ablage/leeren', { body: {} }).then(() => qc.invalidateQueries({ queryKey: ['ablage'] }))}>
            Leeren
          </button>
        )}
        <button type="button" className="ablage-zu" aria-label="Schließen" onClick={schliessen}>
          ×
        </button>
      </header>
      {fehler && <p className="fehler">{fehler}</p>}
      {!l.length ? (
        <div className="ablage-leer">
          <p>Noch leer.</p>
          <p className="leise">
            Lege Chats, Dateien oder markierte Textstellen mit <b>📋 Ablegen</b> hierher – oder zieh sie herein. Im Chat holst du sie mit <b>Aus Ablage</b> oder ziehst die Karte hinein.
          </p>
        </div>
      ) : (
        <ul className="ablage-liste">
          {l.map((e) => (
            <li
              key={e.id}
              className={`ablage-karte art-${e.art}`}
              draggable
              data-testid="ablage-eintrag"
              onDragStart={(ev) => {
                ev.dataTransfer.setData(ABLAGE_MIME, JSON.stringify([e]));
                ev.dataTransfer.setData('text/plain', e.text ?? e.titel);
                ev.dataTransfer.effectAllowed = 'copy';
              }}
            >
              <span className="ablage-symbol" aria-hidden>
                <Em e={SYMBOL[e.art]} />
              </span>
              <span className="ablage-text">
                {e.pfad && e.art !== 'chat' ? (
                  <a href={bibliothekUrl(e.pfad)} onClick={linkKlick} className="ablage-titel">
                    {e.titel}
                  </a>
                ) : e.chatId ? (
                  <a href={`/chats/${e.chatId}`} onClick={linkKlick} className="ablage-titel">
                    {e.titel}
                  </a>
                ) : (
                  <span className="ablage-titel">{e.titel}</span>
                )}
                <span className="leise ablage-herkunft">
                  {e.art === 'text' ? (e.quelle ? e.quelle.split('/').pop() : 'Text') : (e.gebaeude ?? '')} · {alter(e.zeit)}
                </span>
              </span>
              <button type="button" className="ablage-weg" aria-label={`${e.titel} aus der Ablage nehmen`} onClick={() => void entfernen(e.id)}>
                ×
              </button>
            </li>
          ))}
        </ul>
      )}
    </aside>
  );
}

/** im Chat/Schreibtisch: „Aus Ablage“ – Einträge mit Häkchen wählen */
export function AusAblageWahl({ gewaehlt, setGewaehlt }: { gewaehlt: AblageEintrag[]; setGewaehlt: (l: AblageEintrag[]) => void }) {
  const a = useAblage();
  const [offen, setOffen] = useState(false);
  const qc = useQueryClient();
  const l = a.data ?? [];
  const ref = useRef<HTMLDivElement>(null);
  const apple = useDesign() === 'apple';
  useEffect(() => {
    if (!offen) return;
    const weg = (e: MouseEvent) => {
      if (!ref.current?.contains(e.target as Node)) setOffen(false);
    };
    document.addEventListener('pointerdown', weg);
    return () => document.removeEventListener('pointerdown', weg);
  }, [offen]);
  if (!l.length) return null;
  const an = (id: string) => gewaehlt.some((x) => x.id === id);
  return (
    <div className="aus-ablage" ref={ref}>
      <button type="button" className="anhang-knopf" aria-expanded={offen} onClick={() => setOffen((x) => !x)} data-testid="aus-ablage" title="Aus Ablage">
        {apple ? (
          <>
            <Em e="📋" />
            <Unsichtbar>Aus Ablage</Unsichtbar>
          </>
        ) : (
          <>
            <Em e="📋" /> Aus Ablage
          </>
        )}
      </button>
      {offen && (
        <div className="aus-ablage-liste" role="listbox" aria-multiselectable="true" aria-label="Aus der Zwischenablage anhängen">
          {l.map((e) => (
            <label key={e.id} className="aus-ablage-zeile">
              <input
                type="checkbox"
                checked={an(e.id)}
                onChange={async () => {
                  // nach jeder Wahl zuklappen – die Liste liegt sonst (am Handy) über „Senden“
                  setOffen(false);
                  if (an(e.id)) return setGewaehlt(gewaehlt.filter((x) => x.id !== e.id));
                  // Chats vor dem Anhängen auffrischen (der Chat lief vielleicht weiter)
                  const neu = e.art === 'chat' ? await api<AblageEintrag>(`/api/ablage/${e.id}/auffrischen`, { body: {} }).catch(() => e) : e;
                  setGewaehlt([...gewaehlt, neu]);
                  void qc.invalidateQueries({ queryKey: ['ablage'] });
                }}
              />
              <Em e={SYMBOL[e.art]} /> <span className="aus-ablage-titel">{e.titel}</span>
            </label>
          ))}
        </div>
      )}
    </div>
  );
}

/** gewählte Einträge als Chips über dem Eingabefeld */
export function AblageChips({ gewaehlt, setGewaehlt }: { gewaehlt: AblageEintrag[]; setGewaehlt: (l: AblageEintrag[]) => void }) {
  if (!gewaehlt.length) return null;
  return (
    <div className="ablage-chips" aria-label="Aus der Ablage angehängt">
      {gewaehlt.map((e) => (
        <span key={e.id} className="ablage-chip" data-testid="ablage-chip">
          <Em e={SYMBOL[e.art]} /> {e.titel}
          <button type="button" aria-label={`${e.titel} nicht anhängen`} onClick={() => setGewaehlt(gewaehlt.filter((x) => x.id !== e.id))}>
            ×
          </button>
        </span>
      ))}
    </div>
  );
}
