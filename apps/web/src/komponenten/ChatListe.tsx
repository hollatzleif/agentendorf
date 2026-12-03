// E263: Chats nach letzter Aktivität (Server sortiert), mit letzter Nachricht als Vorschau; Suche über Titel UND alle
// Nachrichten von Leif und den Modellen – der Treffer wird angezeigt.
import { useEffect, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import type { ChatInfo } from '@dorf/shared';
import { api } from '../api';
import { linkKlick } from '../router';
import { laufStatusText, zeitKurz } from '../texte';

/** Eingabe erst nach kurzer Pause an den Server */
export function useVerzoegert<T>(wert: T, ms = 250): T {
  const [v, setV] = useState(wert);
  useEffect(() => {
    const t = setTimeout(() => setV(wert), ms);
    return () => clearTimeout(t);
  }, [wert, ms]);
  return v;
}

export function ChatListe({ gebaeude }: { gebaeude?: string }) {
  const qc = useQueryClient();
  const [eingabe, setEingabe] = useState('');
  const [archiv, setArchiv] = useState(false);
  const q = useVerzoegert(eingabe.trim());
  const params = new URLSearchParams();
  if (gebaeude) params.set('gebaeude', gebaeude);
  if (q) params.set('q', q);
  if (archiv) params.set('archiv', '1');
  const chats = useQuery({ queryKey: ['chats', gebaeude ?? '', q, archiv], queryFn: () => api<ChatInfo[]>(`/api/chats?${params}`) });
  const nUngelesen = chats.data?.filter((c) => c.ungelesen).length ?? 0;
  // E264: anheften / archivieren direkt in der Liste
  const aendern = async (id: string, b: { angeheftet?: boolean; archiviert?: boolean }) => {
    await api(`/api/chats/${id}`, { methode: 'PATCH', body: b }).catch(() => undefined);
    await qc.invalidateQueries({ queryKey: ['chats'] });
  };
  return (
    <div className="chat-uebersicht">
      <div className="chat-liste-kopf">
        <input type="search" placeholder="Chats durchsuchen (Titel und Nachrichten) …" value={eingabe} onChange={(e) => setEingabe(e.target.value)} aria-label="Chats durchsuchen" />
        <label className="schalter">
          <input type="checkbox" checked={archiv} onChange={(e) => setArchiv(e.target.checked)} /> Archiv
        </label>
        {nUngelesen > 0 && !archiv && (
          <button
            type="button"
            className="klein"
            onClick={() => void api('/api/chats/alle-gelesen', { body: gebaeude ? { gebaeude } : {} }).then(() => qc.invalidateQueries({ queryKey: ['chats'] }))}
          >
            Alle gelesen ({nUngelesen})
          </button>
        )}
      </div>
      {chats.data?.length === 0 && <p className="leise">{q ? 'Nichts gefunden.' : archiv ? 'Das Archiv ist leer.' : 'Noch keine Chats.'}</p>}
      <ul className="chatliste chats">
        {chats.data?.map((c) => (
          <li key={c.id} data-testid="chat-eintrag" className={`${c.ungelesen ? 'ungelesen' : ''}${c.angeheftet ? ' angeheftet' : ''}`}>
            <span className="chat-eintrag-knoepfe">
              <button type="button" className="klein" onClick={() => void aendern(c.id, { angeheftet: !c.angeheftet })} title={c.angeheftet ? 'Lösen' : 'Anheften'} aria-label={c.angeheftet ? `${c.titel} lösen` : `${c.titel} anheften`} aria-pressed={!!c.angeheftet}>
                📌
              </button>
              <button type="button" className="klein" onClick={() => void aendern(c.id, { archiviert: !c.archiviert })} title={c.archiviert ? 'Aus dem Archiv holen' : 'Archivieren'} aria-label={c.archiviert ? `${c.titel} aus dem Archiv holen` : `${c.titel} archivieren`}>
                {c.archiviert ? '📤' : '🗄️'}
              </button>
            </span>
            {c.ungelesen && <span className="ungelesen-punkt" title="Neue Antwort" data-testid="ungelesen" />}
            <a href={`/chats/${c.id}`} onClick={linkKlick}>
              {c.titel}
            </a>
            {(c.treffer ?? c.vorschau) && (
              <div className={`chat-vorschau${c.treffer ? ' treffer' : ''}`} data-testid={c.treffer ? 'chat-treffer' : undefined}>
                {c.treffer ? `🔎 ${c.treffer}` : `${c.von === 'nutzer' ? 'Du: ' : ''}${c.vorschau}`}
              </div>
            )}
            <div className="leise">
              {!gebaeude && `${c.gebaeude} · `}
              {zeitKurz(c.geaendert)} · {c.motor}
              {c.status && c.status !== 'fertig' && <span className={`lauf-chip ${c.status}`}> {laufStatusText(c.status)}</span>}
            </div>
          </li>
        ))}
      </ul>
    </div>
  );
}
