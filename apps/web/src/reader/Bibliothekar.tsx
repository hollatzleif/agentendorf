// E260: Bibliothekar-Fenster – klein, verschiebbar, über allem. Öffnet sich auf „Bibliothekar fragen“/„Ändern lassen“
// (Ereignis dorf:bibliothekar aus der Auswahl-Leiste), fragt kurz nach, startet die Aktion Bibliothek/bibliothekar und
// zeigt danach den Chat eingebettet – Folgefragen laufen im selben Chat.
import { lazy, Suspense, useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { api, ApiFehler } from '../api';
import { linkKlick } from '../router';
import type { BibliothekarAnfrage } from './AuswahlLeiste';

const ChatSeite = lazy(() => import('../seiten/Chat').then((m) => ({ default: m.ChatSeite })));

export default function BibliothekarFenster({ anfrage, schliessen }: { anfrage: BibliothekarAnfrage; schliessen: () => void }) {
  const [frage, setFrage] = useState('');
  const [chatId, setChatId] = useState<string | null>(null);
  const [fehler, setFehler] = useState('');
  const [laeuft, setLaeuft] = useState(false);
  const [pos, setPos] = useState<{ x: number; y: number } | null>(null);
  const ziehen = useRef<{ dx: number; dy: number } | null>(null);
  const fenster = useRef<HTMLDivElement>(null);
  const feld = useRef<HTMLTextAreaElement>(null);

  // neue Anfrage → neues Gespräch
  useEffect(() => {
    setChatId(null);
    setFrage('');
    setFehler('');
    requestAnimationFrame(() => feld.current?.focus());
  }, [anfrage]);

  useEffect(() => {
    const k = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !chatId) schliessen();
    };
    window.addEventListener('keydown', k);
    return () => window.removeEventListener('keydown', k);
  }, [chatId, schliessen]);

  const starten = async () => {
    if (laeuft) return;
    setLaeuft(true);
    setFehler('');
    try {
      const r = await api<{ chatId: string }>('/api/aktionen/starten', {
        body: { id: 'Bibliothek/bibliothekar', eingaben: { pfad: anfrage.pfad, auswahl: anfrage.auswahl.slice(0, 8000), frage: frage.trim(), seite: anfrage.seite ? String(anfrage.seite) : '', modus: anfrage.modus } },
      });
      setChatId(r.chatId);
    } catch (e) {
      setFehler(e instanceof ApiFehler ? e.message : String(e));
    } finally {
      setLaeuft(false);
    }
  };

  const ziel = (document.fullscreenElement as HTMLElement | null) ?? document.body;
  const aendern = anfrage.modus === 'aendern';
  return createPortal(
    <div
      className="bibliothekar"
      role="dialog"
      aria-label="Bibliothekar"
      ref={fenster}
      style={pos ? { left: pos.x, top: pos.y, right: 'auto', bottom: 'auto' } : undefined}
      data-testid="bibliothekar"
    >
      <div
        className="bibliothekar-kopf"
        onPointerDown={(e) => {
          if ((e.target as HTMLElement).closest('button, a')) return;
          const b = fenster.current!.getBoundingClientRect();
          ziehen.current = { dx: e.clientX - b.left, dy: e.clientY - b.top };
          (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
        }}
        onPointerMove={(e) => {
          if (!ziehen.current) return;
          const b = fenster.current!.getBoundingClientRect();
          setPos({ x: Math.max(0, Math.min(window.innerWidth - b.width, e.clientX - ziehen.current.dx)), y: Math.max(0, Math.min(window.innerHeight - 48, e.clientY - ziehen.current.dy)) });
        }}
        onPointerUp={() => (ziehen.current = null)}
      >
        <span aria-hidden>📚</span>
        <strong>Bibliothekar</strong>
        <span className="leise bibliothekar-datei" title={anfrage.pfad}>
          {anfrage.pfad.split('/').pop()}
          {anfrage.seite ? ` · S. ${anfrage.seite}` : ''}
        </span>
        {chatId && (
          <a className="bibliothekar-knopf" href={`/chats/${chatId}`} onClick={linkKlick} title="Als ganzen Chat öffnen" aria-label="Als ganzen Chat öffnen">
            ↗
          </a>
        )}
        <button type="button" className="bibliothekar-knopf" onClick={schliessen} aria-label="Bibliothekar schließen">
          ×
        </button>
      </div>
      <blockquote className="bibliothekar-zitat">{anfrage.auswahl.length > 400 ? `${anfrage.auswahl.slice(0, 397)}…` : anfrage.auswahl}</blockquote>
      {!chatId ? (
        <form
          className="bibliothekar-frage"
          onSubmit={(e) => {
            e.preventDefault();
            void starten();
          }}
        >
          <textarea
            ref={feld}
            rows={3}
            value={frage}
            onChange={(e) => setFrage(e.target.value)}
            placeholder={aendern ? 'Was soll an der Stelle anders werden? (leer = sprachlich glätten)' : 'Deine Frage dazu (leer = einfach erklären)'}
            aria-label={aendern ? 'Änderungswunsch' : 'Frage an den Bibliothekar'}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && !e.shiftKey) {
                e.preventDefault();
                void starten();
              }
            }}
          />
          {fehler && <p className="fehler">{fehler}</p>}
          <button type="submit" className="klein haupt" disabled={laeuft}>
            {laeuft ? 'Starte …' : aendern ? '✨ Ändern lassen' : '💬 Fragen'}
          </button>
        </form>
      ) : (
        <div className="bibliothekar-chat">
          <Suspense fallback={<p className="leise">Lade …</p>}>
            <ChatSeite id={chatId} eingebettet />
          </Suspense>
        </div>
      )}
    </div>,
    ziel,
  );
}
