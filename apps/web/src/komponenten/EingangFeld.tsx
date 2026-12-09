// E266: Ein Eingang für alles – ein Feld, der Code rät sofort und ohne KI, was es ist (To-do, Termin, Notiz, Auftrag an den
// Bürgermeister). Leif kann die Wahl ändern; seine Wahl gilt dann für diesen Eintrag. Vorlagen füllen das Feld, der erste
// Platzhalter ist danach markiert. Genutzt vom Eingabefenster (überall, Taste E) und von der Schnelleingabe des Programms.
import { useEffect, useMemo, useRef, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { eingangEinordnen, platzhalter, terminAusText, todoAusText, type AuftragsVorlage, type EingangArt } from '@dorf/shared';
import { api, ApiFehler, offlineGemerkt } from '../api';
import { Ikon, IkonText } from '../apple/Ikon';
import { DiktierKnopf, diktatAnhaengen } from './Diktat';

const ARTEN: { art: EingangArt; text: string; e: string }[] = [
  { art: 'todo', text: 'To-do', e: '🧺' },
  { art: 'termin', text: 'Termin', e: '📅' },
  { art: 'notiz', text: 'Notiz', e: '📝' },
  { art: 'auftrag', text: 'Bürgermeister', e: '🎩' },
];
const FERTIG: Record<EingangArt, string> = {
  todo: '✓ Auf der To-do-Liste',
  termin: '✓ Im Kalender',
  notiz: '✓ Notiert',
  auftrag: '✓ Beim Bürgermeister',
};

const heute = () => new Date().toLocaleDateString('sv-SE', { timeZone: 'Europe/Vienna' });

function terminText(t: NonNullable<ReturnType<typeof terminAusText>>) {
  const tag = (s: string) => new Date(`${s.slice(0, 10)}T12:00:00Z`).toLocaleDateString('de-AT', { weekday: 'short', day: '2-digit', month: '2-digit', timeZone: 'UTC' });
  return `${t.titel} · ${tag(t.start)}${t.ganztags ? ' (ganztags)' : `, ${t.start.slice(11)}–${t.ende.slice(11)}`}${t.ort ? ` · 📍 ${t.ort}` : ''}`;
}

export function EingangFeld({ autoFokus = true, fertig, zeilen = 3 }: { autoFokus?: boolean; fertig?: (art: EingangArt) => void; zeilen?: number }) {
  const qc = useQueryClient();
  const [text, setText] = useState('');
  const [gewaehlt, setGewaehlt] = useState<EingangArt | null>(null);
  const [meldung, setMeldung] = useState('');
  const [laeuft, setLaeuft] = useState(false);
  const feld = useRef<HTMLTextAreaElement>(null);
  const vorlagen = useQuery({ queryKey: ['vorlagen'], queryFn: () => api<AuftragsVorlage[]>('/api/vorlagen'), staleTime: 60_000 });

  useEffect(() => {
    if (autoFokus) feld.current?.focus();
  }, [autoFokus]);

  const geraten = useMemo(() => eingangEinordnen(text), [text]);
  const art = gewaehlt ?? geraten.art;
  // ein Präfix („notiz:“) entfernt der Code nur, wenn Leif nicht selbst gewählt hat
  const inhalt = (gewaehlt ? text : geraten.text).trim();
  const termin = art === 'termin' && inhalt ? terminAusText(inhalt, Date.now()) : null;
  const offen = art === 'auftrag' ? platzhalter(inhalt) : [];

  const waehlen = (a: EingangArt) => {
    setGewaehlt(a);
    feld.current?.focus();
  };

  const vorlageEinsetzen = (v: AuftragsVorlage) => {
    setText(v.text);
    setGewaehlt('auftrag');
    requestAnimationFrame(() => {
      const f = feld.current;
      if (!f) return;
      f.focus();
      const i = v.text.indexOf('{');
      const j = i >= 0 ? v.text.indexOf('}', i) : -1;
      if (i >= 0 && j > i) f.setSelectionRange(i, j + 1);
      else f.setSelectionRange(v.text.length, v.text.length);
    });
  };

  const abschicken = async () => {
    if (!inhalt || laeuft) return;
    if (art === 'termin' && !termin) return setMeldung('⚠️ Kein Datum erkannt – z. B. „morgen 14 Uhr Zahnarzt“');
    if (offen.length) return setMeldung(`⚠️ Noch offen: ${offen.map((p) => `{${p}}`).join(', ')}`);
    setLaeuft(true);
    setMeldung('');
    try {
      if (art === 'todo') {
        const [erste, ...rest] = inhalt.split('\n');
        await api('/api/todos', { body: { ...todoAusText(erste!, heute()), ...(rest.length ? { notiz: rest.join('\n') } : {}) } });
        void qc.invalidateQueries({ queryKey: ['liste'] });
      } else if (art === 'termin') {
        await api('/api/kalender/schnell', { body: { text: inhalt } });
        void qc.invalidateQueries({ queryKey: ['kalender'] });
      } else if (art === 'notiz') await api('/api/notiz', { body: { text: inhalt.slice(0, 4000) } });
      else {
        await api('/api/schreibtisch', { body: { text: inhalt } });
        void qc.invalidateQueries({ queryKey: ['schreibtisch'] });
      }
      setText('');
      setGewaehlt(null);
      setMeldung(FERTIG[art]);
      fertig?.(art);
    } catch (e) {
      if (offlineGemerkt(e)) {
        setText('');
        setGewaehlt(null);
        setMeldung(`📶 ${(e as ApiFehler).message}`);
      } else setMeldung(`⚠️ ${e instanceof ApiFehler ? e.message : String(e)}`);
    } finally {
      setLaeuft(false);
    }
  };

  const hinweis =
    art === 'termin'
      ? termin
        ? `📅 ${terminText(termin)}`
        : 'Termin: Datum und Uhrzeit, z. B. „Fr 9:30 Sprechstunde @Uni“'
      : art === 'auftrag' && offen.length
        ? `Platzhalter ausfüllen: ${offen.map((p) => `{${p}}`).join(', ')}`
        : !gewaehlt && text.trim()
          ? `Geraten: ${ARTEN.find((a) => a.art === art)!.text} (${geraten.grund}) – oben änderbar`
          : 'Enter schickt ab · Umschalt+Enter neue Zeile';

  return (
    <form
      className="eingang-feld"
      aria-label="Schnelleingabe"
      onSubmit={(e) => {
        e.preventDefault();
        void abschicken();
      }}
    >
      <div className="schnell-ziele" role="radiogroup" aria-label="Was ist es?">
        {ARTEN.map((a) => (
          <button
            key={a.art}
            type="button"
            role="radio"
            aria-checked={art === a.art}
            className={`${art === a.art ? 'aktiv' : ''}${art === a.art && !gewaehlt ? ' geraten' : ''}`}
            title={art === a.art && !gewaehlt ? 'vom Code geraten' : undefined}
            onClick={() => waehlen(a.art)}
          >
            <Ikon e={a.e} /> {a.text}
          </button>
        ))}
      </div>
      <textarea
        ref={feld}
        rows={zeilen}
        value={text}
        onChange={(e) => setText(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) {
            e.preventDefault();
            void abschicken();
          }
        }}
        placeholder="To-do, Termin, Notiz oder Auftrag – einfach schreiben"
        aria-label="Text"
        maxLength={20_000}
      />
      {!!vorlagen.data?.length && (art === 'auftrag' || !text.trim()) && (
        <div className="eingang-vorlagen" aria-label="Vorlagen">
          {vorlagen.data.map((v) => (
            <button key={v.id} type="button" className="klein" onClick={() => vorlageEinsetzen(v)} title={v.text}>
              {v.titel}
            </button>
          ))}
        </div>
      )}
      <div className="schnell-fuss">
        <span className="leise" data-testid="eingang-hinweis">
          {meldung ? <IkonText text={meldung} /> : <IkonText text={hinweis} />}
        </span>
        <DiktierKnopf
          onText={(t) => {
            setText((alt) => diktatAnhaengen(alt, t));
            feld.current?.focus();
          }}
          onFehler={setMeldung}
        />
        <button type="submit" className="haupt" disabled={laeuft || !inhalt}>
          Abschicken
        </button>
      </div>
    </form>
  );
}
