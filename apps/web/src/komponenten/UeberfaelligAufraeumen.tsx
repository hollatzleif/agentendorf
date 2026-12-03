// E267: Schritt „Überfälliges aufräumen“ der Wochenreview – jedes überfällige To-do bekommt eine Entscheidung:
// erledigt, diese/nächste Woche, ohne Datum oder weg (Papierkorb).
import { useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import type { TodoInfo } from '@dorf/shared';
import { api, ApiFehler } from '../api';
import { ort, tagPlus } from './MarktKalender';

export function UeberfaelligAufraeumen({ montag }: { montag: string }) {
  const qc = useQueryClient();
  const todos = useQuery({ queryKey: ['liste', 'todo'], queryFn: () => api<TodoInfo[]>('/api/todos') });
  const [fehler, setFehler] = useState('');
  const heute = ort(new Date().toISOString()).tag;
  const alt = (todos.data ?? []).filter((t) => !t.erledigt && t.faellig && t.faellig < heute).sort((a, b) => a.faellig!.localeCompare(b.faellig!));

  const tun = async (f: () => Promise<unknown>) => {
    setFehler('');
    try {
      await f();
    } catch (e) {
      setFehler(e instanceof ApiFehler ? e.message : String(e));
    }
    void qc.invalidateQueries({ queryKey: ['liste'] });
    void qc.invalidateQueries({ queryKey: ['wartet'] });
  };
  const aendern = (t: TodoInfo, body: Record<string, unknown>) => tun(() => api('/api/todos', { methode: 'PATCH', body: { pfad: t.pfad, basisVersion: t.version, ...body } }));

  if (todos.isPending) return <p className="leise">Lade …</p>;
  if (!alt.length) return <p data-testid="aufraeumen-leer">Nichts überfällig. 🎉</p>;
  return (
    <div data-testid="aufraeumen">
      {fehler && <p className="fehler">{fehler}</p>}
      <p className="leise">{alt.length} überfällig – für jedes eine Entscheidung, dann ist der Kopf frei.</p>
      <ul className="aufraeumen-liste">
        {alt.map((t) => (
          <li key={t.pfad}>
            <span>
              {t.wichtig ? '⭐ ' : ''}
              {t.titel} <span className="leise">· seit {t.faellig}</span>
            </span>
            <span className="wartet-knoepfe">
              <button type="button" aria-label={`${t.titel} erledigt`} onClick={() => void aendern(t, { erledigt: true })}>
                ✓ Erledigt
              </button>
              <button type="button" aria-label={`${t.titel} diese Woche`} onClick={() => void aendern(t, { faellig: heute < montag ? montag : heute })}>
                Diese Woche
              </button>
              <button type="button" aria-label={`${t.titel} nächste Woche`} onClick={() => void aendern(t, { faellig: tagPlus(montag, 7) })}>
                Nächste Woche
              </button>
              <button type="button" aria-label={`${t.titel} ohne Datum`} onClick={() => void aendern(t, { faellig: '' })}>
                Ohne Datum
              </button>
              <button
                type="button"
                aria-label={`${t.titel} löschen`}
                onClick={() => void tun(() => api(`/api/todos?pfad=${encodeURIComponent(t.pfad)}`, { methode: 'DELETE' }))}
              >
                🗑️
              </button>
            </span>
          </li>
        ))}
      </ul>
    </div>
  );
}
