import { istProgramm, schnellSchliessen } from './desktop';
import { useEffect } from 'react';
import { EingangFeld } from '../komponenten/EingangFeld';

/**
 * Schnelleingabe (Etappe 6, E266): kleines Fenster, das das Desktop-Programm per Tastenkürzel öffnet – auch im Browser
 * unter /schnell nutzbar. Seit E266 derselbe Eingang wie in der App: To-do, Termin, Notiz oder Bürgermeister, vom Code
 * geraten und änderbar. Enter schickt ab, Umschalt+Enter macht eine neue Zeile, Esc schließt.
 */
export function Schnelleingabe() {
  useEffect(() => {
    const taste = (e: KeyboardEvent) => {
      if (e.key === 'Escape') void schnellSchliessen();
    };
    window.addEventListener('keydown', taste);
    return () => window.removeEventListener('keydown', taste);
  }, []);
  return (
    <main className="schnell">
      <EingangFeld fertig={() => istProgramm() && setTimeout(() => void schnellSchliessen(), 700)} />
    </main>
  );
}
