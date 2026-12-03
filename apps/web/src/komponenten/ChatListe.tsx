// E263: Chats nach letzter Aktivität (Server sortiert), mit letzter Nachricht als Vorschau; Suche über Titel UND alle
// Nachrichten von Leif und den Modellen – der Treffer wird angezeigt.
import { useEffect, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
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
  const [eingabe, setEingabe] = useState('');
  const q = useVerzoegert(eingabe.trim());
  const params = new URLSearchParams();
  if (gebaeude) params.set('gebaeude', gebaeude);
  if (q) params.set('q', q);
  const chats = useQuery({ queryKey: ['chats', gebaeude ?? '', q], queryFn: () => api<ChatInfo[]>(`/api/chats?${params}`) });
  return (
    <div className="chat-uebersicht">
      <input type="search" placeholder="Chats durchsuchen (Titel und Nachrichten) …" value={eingabe} onChange={(e) => setEingabe(e.target.value)} aria-label="Chats durchsuchen" />
      {chats.data?.length === 0 && <p className="leise">{q ? 'Nichts gefunden.' : 'Noch keine Chats.'}</p>}
      <ul className="chatliste chats">
        {chats.data?.map((c) => (
          <li key={c.id} data-testid="chat-eintrag">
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
