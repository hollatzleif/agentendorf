import { Fragment, useCallback, useEffect, useRef, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import type { AblageEintrag, ChatDetail, ChatNachricht, DateiKarte, LaufInfo } from '@dorf/shared';
import { AblageChips, ablegen, AblegenKnopf, ablageAusZiehen, ablageZuNachricht, AusAblageWahl, istAblageZiehen } from '../ablage/Ablage';
import { useTabAktiv } from '../tabs/tabs';
import { api, ApiFehler } from '../api';
import { bibliothekUrl, linkKlick } from '../router';
import { useLiveText } from '../live';
import { Markdown } from '../komponenten/Markdown';
import { laufStatusText, stufeText } from '../texte';
import { DiktierKnopf, diktatAnhaengen } from '../komponenten/Diktat';
import { AnhangWahl, DateiKarten, DateiOeffnenKontext, dateienAus, dateienHinzufuegen, nachrichtTeilen } from '../komponenten/Anhaenge';
import { DateiSeitenleiste } from '../komponenten/DateiSeitenleiste';
import { useDesign } from '../apple/design';
import { Chevron, Em, PfeilHoch, Unsichtbar } from '../apple/wissen-teile';

/** `eingebettet` (E197): als Seitenleiste im Editor – ohne Rücksprung und Kopfzeilen */
export function ChatSeite({ id, eingebettet }: { id: string; eingebettet?: boolean }) {
  const qc = useQueryClient();
  const chat = useQuery({ queryKey: ['chat', id], queryFn: () => api<ChatDetail>(`/api/chats/${id}`) });
  const [text, setText] = useState('');
  const [dateien, setDateien] = useState<File[]>([]);
  // E258: aus der Zwischenablage angehängt (Vault-Pfade + Zitate)
  const bereich = useRef<HTMLElement>(null);
  const [ausAblage, setAusAblage] = useState<AblageEintrag[]>([]);
  const [laedt, setLaedt] = useState(false);
  const [ziehen, setZiehen] = useState(false);
  const [fehler, setFehler] = useState('');
  // Datei in der Seitenleiste (nur in der vollen Chat-Seite; eingebettet – z. B. im Editor – bleibt es beim neuen Tab)
  const [seite, setSeite] = useState<DateiKarte | null>(null);
  const seiteSchliessen = useCallback(() => setSeite(null), []);
  const unten = useRef<HTMLDivElement>(null);
  const aktiv = chat.data?.laeufe.find((l) => ['wartend', 'laeuft', 'wartet_freigabe'].includes(l.status));
  const live = useLiveText(aktiv?.status === 'laeuft' ? aktiv.id : undefined);
  const apple = useDesign() === 'apple';
  useGelesen(id, chat.data);

  useEffect(() => {
    unten.current?.scrollIntoView({ block: 'end' });
  }, [chat.data?.nachrichten.length, live.length > 0]);

  if (chat.isPending) return <p>Lade Chat …</p>;
  if (chat.isError) return <p className="fehler">{chat.error.message}</p>;
  const c = chat.data;

  const senden = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!text.trim() && !dateien.length && !ausAblage.length) return;
    setFehler('');
    // Feld sofort leeren (E187): Leif tippt gleich die nächste Nachricht – die darf die Antwort des Servers nicht wegwischen
    const gesendet = text;
    const mit = dateien;
    const ablage = ausAblage;
    setText('');
    setDateien([]);
    setAusAblage([]);
    const n = ablageZuNachricht(gesendet, ablage);
    try {
      if (mit.length) {
        // E190: Dateien gehen mit (multipart) – auch während ein Lauf läuft (dann in die Warteschlange)
        setLaedt(true);
        const f = new FormData();
        f.append('text', n.text);
        for (const p of n.pfade) f.append('pfad', p);
        for (const d of mit) f.append('datei', d, d.name);
        await api(`/api/chats/${id}/nachricht`, { formular: f });
      } else await api(`/api/chats/${id}/nachricht`, { body: { text: n.text, anhaenge: n.pfade } });
      await qc.invalidateQueries({ queryKey: ['chat', id] });
    } catch (err) {
      setText((jetzt) => jetzt || gesendet);
      setDateien((jetzt) => (jetzt.length ? jetzt : mit));
      setAusAblage((jetzt) => (jetzt.length ? jetzt : ablage));
      setFehler(err instanceof ApiFehler ? err.message : String(err));
    } finally {
      setLaedt(false);
    }
  };
  const laufVon = new Map(c.laeufe.map((l) => [l.id, l]));
  // erzeugte Dateien eines Laufs nach seiner letzten Nachricht zeigen
  const letzteJeLauf = new Map<string, number>();
  for (const n of c.nachrichten) if (n.laufId) letzteJeLauf.set(n.laufId, n.id);

  return (
    <DateiOeffnenKontext.Provider value={eingebettet ? null : setSeite}>
    {!eingebettet && <ChatBefehle id={id} bereich={bereich} />}
    {seite && !eingebettet && <DateiSeitenleiste datei={seite} schliessen={seiteSchliessen} />}
    <section
      ref={bereich}
      data-bereich={eingebettet ? undefined : 'chat'}
      className={`chat${ziehen ? ' ziehen' : ''}${eingebettet ? ' eingebettet' : ''}${seite && !eingebettet ? ' mit-seitenleiste' : ''}`}
      onDragOver={(e) => {
        if (Array.from(e.dataTransfer.types).includes('Files') || istAblageZiehen(e.dataTransfer)) {
          e.preventDefault();
          setZiehen(true);
        }
      }}
      onDragLeave={(e) => {
        if (e.currentTarget === e.target) setZiehen(false);
      }}
      onDrop={(e) => {
        setZiehen(false);
        // E258: Karte aus der Zwischenablage hineingezogen
        const aus = ablageAusZiehen(e.dataTransfer);
        if (aus.length) {
          e.preventDefault();
          setAusAblage((l) => [...l, ...aus.filter((x) => !l.some((y) => y.id === x.id))]);
          return;
        }
        const neu = dateienAus(e.dataTransfer);
        if (!neu.length) return;
        e.preventDefault();
        dateienHinzufuegen(dateien, neu, setDateien, setFehler);
      }}
    >
      {eingebettet ? (
        <p className="leise">
          <a href={`/chats/${id}`} onClick={linkKlick}>
            {c.titel}
          </a>
        </p>
      ) : (
        <>
          <a href={`/gebaeude/${encodeURIComponent(c.gebaeude)}?reiter=chats`} onClick={linkKlick} className="zurueck">
            {apple ? <Chevron richtung="links" /> : '←'} {c.gebaeude}
          </a>
          <ChatKopf c={c} />
        </>
      )}
      {c.elternChatId && (
        <p className="leise">
          Helfer des{' '}
          <a href={`/chats/${c.elternChatId}`} onClick={linkKlick}>
            Bürgermeisters
          </a>
          {c.planId ? ' (aus einem Plan)' : ''}
        </p>
      )}
      <p className="leise chat-info">
        {!eingebettet && <AblegenKnopf was={{ art: 'chat', chatId: id }} klasse="chat-ablegen" text="📋" titel="Diesen Chat in die Zwischenablage legen" />}{' '}
        {c.motor} · {c.modell} ({stufeText(c.stufe)})
        {c.spiegelPfad && (
          <>
            {' · '}
            <a href={bibliothekUrl(c.spiegelPfad)} onClick={linkKlick}>
              Chat im Vault
            </a>
          </>
        )}
        {c.protokollPfad && (
          <>
            {' · '}
            <a href={bibliothekUrl(c.protokollPfad)} onClick={linkKlick}>
              Protokoll
            </a>
          </>
        )}
      </p>

      <div className="nachrichten">
        {c.nachrichten.map((n) => {
          const l = n.laufId ? laufVon.get(n.laufId) : undefined;
          const istLetzte = !!n.laufId && letzteJeLauf.get(n.laufId) === n.id;
          return (
            <Fragment key={n.id}>
              <Nachricht n={n} anhaenge={n.rolle === 'nutzer' ? l?.anhaenge : undefined} />
              {istLetzte && l?.dateien?.length ? (
                <div className="nachricht agent erzeugt">
                  <DateiKarten karten={l.dateien} titel="📂 Erzeugte Dateien" />
                </div>
              ) : null}
            </Fragment>
          );
        })}
        {aktiv && (
          <div className="nachricht agent laufend">
            <LaufKopf l={aktiv} />
            {live ? <Markdown inhalt={live} pfad="" /> : <p className="leise">{aktiv.status === 'laeuft' ? 'Der Agent arbeitet …' : laufStatusText(aktiv.status)}</p>}
          </div>
        )}
        {/* E185: nachgeschobene Nachrichten warten sichtbar, bis der aktuelle Schritt fertig ist */}
        {(c.wartend ?? []).map((w) => (
          <div key={`w${w.id}`} className="nachricht nutzer wartend">
            <div className="leise">
              <Em e="⏳" /> wartet – kommt nach dem aktuellen Schritt dran{' '}
              <button
                type="button"
                className="klein"
                title="Diese Nachricht doch nicht schicken"
                aria-label="Wartende Nachricht entfernen"
                onClick={() =>
                  api(`/api/chats/${id}/wartend/${w.id}`, { methode: 'DELETE' })
                    .then(() => qc.invalidateQueries({ queryKey: ['chat', id] }))
                    .catch((e: Error) => setFehler(e.message))
                }
              >
                <Em e="✕" />
              </button>
            </div>
            <p className="nutzertext">{w.text}</p>
            {w.anhaenge && <DateiKarten karten={w.anhaenge} />}
          </div>
        ))}
        <div ref={unten} />
      </div>

      <div className="laeufe leise">
        {c.laeufe.map((l) => (
          <span key={l.id} className={`lauf-chip ${l.status}`} title={l.fehler ?? ''}>
            Lauf {l.nummer}: {laufStatusText(l.status)} · {l.einToken + l.cacheLesen + l.cacheSchreiben} ein / {l.ausToken} aus
            {l.motor === 'api' && l.kostenUsd > 0 ? ` · ~${l.kostenUsd.toFixed(3)} $` : ''}
          </span>
        ))}
      </div>

      <form className="chat-eingabe" onSubmit={senden}>
        <AblageChips gewaehlt={ausAblage} setGewaehlt={setAusAblage} />
        <textarea
          value={text}
          onChange={(e) => setText(e.target.value)}
          onPaste={(e) => {
            // E190: Bildschirmfoto oder kopierte Datei einfügen (Strg/Cmd + V)
            const neu = dateienAus(e.clipboardData);
            if (!neu.length) return;
            e.preventDefault();
            dateienHinzufuegen(dateien, neu, setDateien, setFehler);
          }}
          placeholder={aktiv ? 'Noch etwas vergessen? Schreib es dazu – es kommt nach dem aktuellen Schritt dran …' : 'Weiter im Gespräch …'}
          rows={3}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) void senden(e);
          }}
        />
        <div className="werkzeuge">
          <button type="submit" className="haupt chat-senden" disabled={laedt || (!text.trim() && !dateien.length && !ausAblage.length)}>
            {apple ? (
              <>
                <PfeilHoch />
                <Unsichtbar>{laedt ? 'Lade hoch …' : aktiv ? 'Dazuschreiben' : 'Senden'}</Unsichtbar>
              </>
            ) : laedt ? (
              'Lade hoch …'
            ) : aktiv ? (
              'Dazuschreiben'
            ) : (
              'Senden'
            )}
          </button>
          <AnhangWahl dateien={dateien} setDateien={setDateien} setFehler={setFehler} />
          <AusAblageWahl gewaehlt={ausAblage} setGewaehlt={setAusAblage} />
          <DiktierKnopf onText={(t) => setText((alt) => diktatAnhaengen(alt, t))} onFehler={setFehler} />
          {aktiv && (
            <button type="button" className="gefahr chat-abbrechen" onClick={() => api(`/api/laeufe/${aktiv.id}/abbrechen`, { body: {} }).catch((e: Error) => setFehler(e.message))}>
              Abbrechen
            </button>
          )}
          <span className="leise chat-tipp">Strg/Cmd + Enter sendet · Dateien hineinziehen oder einfügen (je bis 25 MB)</span>
        </div>
        {fehler && <p className="fehler">{fehler}</p>}
      </form>
    </section>
    </DateiOeffnenKontext.Provider>
  );
}

function LaufKopf({ l }: { l: LaufInfo }) {
  return (
    <div className="leise lauf-kopf">
      Lauf {l.nummer} · {laufStatusText(l.status)} · {l.motor} · {l.modell}
    </div>
  );
}

function Nachricht({ n, anhaenge }: { n: ChatNachricht; anhaenge?: DateiKarte[] }) {
  if (n.rolle === 'werkzeug')
    return (
      <details className="nachricht werkzeug">
        <summary>
          <Em e="🔧" /> Werkzeuge
        </summary>
        <pre>{n.text}</pre>
      </details>
    );
  if (n.rolle === 'agent' && !n.text.trim()) return null;
  return (
    <div className={`nachricht ${n.rolle}`}>
      {n.rolle === 'nutzer' && n.anzeige != null ? (
        <>
          {/* E245: Arbeitsanweisung geht ans Modell, Leif sieht nur seine Eingabe (die Anweisung lässt sich aufklappen) */}
          <div data-testid="auftrag-anzeige">
            <Markdown inhalt={n.anzeige} pfad="" />
          </div>
          <details className="arbeitsanweisung" data-testid="arbeitsanweisung">
            <summary className="leise" title="Die vollständige Anweisung an das Modell">
              Arbeitsanweisung
            </summary>
            <NutzerText text={n.text} />
          </details>
        </>
      ) : n.rolle === 'nutzer' ? (
        <NutzerText text={n.text} />
      ) : n.rolle === 'hinweis' ? (
        <div className="hinweis">
          <Markdown inhalt={n.text} pfad="" />
        </div>
      ) : (
        <AgentText text={n.text} />
      )}
      {anhaenge?.length ? <DateiKarten karten={anhaenge} /> : null}
      <div className="leise zeit">{new Date(n.erstellt).toLocaleString('de-AT', { dateStyle: 'short', timeStyle: 'short' })}</div>
    </div>
  );
}

/** E210: Die Zusammenfassung (Auftrag, Getan, Offen …) ist fürs Protokoll – eingeklappt; steht sonst nichts da, offen */
function agentTextTeilen(text: string): [string, string | null] {
  const m = /^##\s*Zusammenfassung\s*$/m.exec(text);
  if (!m) return [text, null];
  return [text.slice(0, m.index).trim(), text.slice(m.index + m[0].length).trim()];
}

function AgentText({ text }: { text: string }) {
  const [antwort, protokoll] = agentTextTeilen(text);
  if (protokoll === null) return <Markdown inhalt={text} pfad="" />;
  if (!antwort) return <Markdown inhalt={protokoll} pfad="" />;
  return (
    <>
      <Markdown inhalt={antwort} pfad="" />
      {protokoll && (
        <details className="protokoll-teil" data-testid="protokoll-teil">
          <summary className="leise">Protokoll</summary>
          <Markdown inhalt={protokoll} pfad="" />
        </details>
      )}
    </>
  );
}

/** E190: Was der Agent an Anhang-Inhalt mitbekommen hat, steht eingeklappt unter Leifs Text */
function NutzerText({ text }: { text: string }) {
  const [vorne, hinten] = nachrichtTeilen(text);
  return (
    <>
      <p className="nutzertext">{vorne}</p>
      {hinten && (
        <details className="anhang-inhalt">
          <summary className="leise">Anhänge, wie der Agent sie sieht</summary>
          <pre>{hinten}</pre>
        </details>
      )}
    </>
  );
}

/** E261: Chat-Befehle aus den Tastenkürzeln (nur im sichtbaren Tab) */
function ChatBefehle({ id, bereich }: { id: string; bereich: React.RefObject<HTMLElement | null> }) {
  const aktiv = useTabAktiv();
  useEffect(() => {
    if (!aktiv) return;
    const f = (e: Event) => {
      const b = (e as CustomEvent<string>).detail;
      if (b === 'chat.eingabe') bereich.current?.querySelector<HTMLTextAreaElement>('.chat-eingabe textarea')?.focus();
      else if (b === 'chat.ablage') bereich.current?.querySelector<HTMLButtonElement>('[data-testid="aus-ablage"]')?.click();
      else if (b === 'chat.ablegen') void ablegen({ art: 'chat', chatId: id });
    };
    window.addEventListener('dorf:befehl', f);
    return () => window.removeEventListener('dorf:befehl', f);
  }, [aktiv, id, bereich]);
  return null;
}

/** E264: gesehen = gelesen – solange der Chat im aktiven Tab sichtbar ist, auch für Antworten, die gerade erst ankommen */
function useGelesen(id: string, c: ChatDetail | undefined) {
  const tabAktiv = useTabAktiv();
  const ungelesen = !!c?.ungelesen;
  useEffect(() => {
    if (!ungelesen || !tabAktiv) return;
    const melden = () => {
      if (document.visibilityState === 'visible') void api(`/api/chats/${id}/gelesen`, { body: {} }).catch(() => undefined);
    };
    melden();
    document.addEventListener('visibilitychange', melden);
    return () => document.removeEventListener('visibilitychange', melden);
  }, [id, ungelesen, tabAktiv, c?.nachrichten.length]);
}

/** E264: Titel umbenennen, anheften, archivieren */
function ChatKopf({ c }: { c: ChatDetail }) {
  const qc = useQueryClient();
  const [bearbeiten, setBearbeiten] = useState(false);
  const [titel, setTitel] = useState(c.titel);
  const [fehler, setFehler] = useState('');
  const aendern = async (b: { titel?: string; angeheftet?: boolean; archiviert?: boolean }) => {
    setFehler('');
    try {
      await api(`/api/chats/${c.id}`, { methode: 'PATCH', body: b });
      await qc.invalidateQueries({ queryKey: ['chat', c.id] });
      await qc.invalidateQueries({ queryKey: ['chats'] });
      setBearbeiten(false);
    } catch (e) {
      setFehler(e instanceof ApiFehler ? e.message : String(e));
    }
  };
  if (bearbeiten)
    return (
      <form
        className="chat-titel-form"
        onSubmit={(e) => {
          e.preventDefault();
          void aendern({ titel });
        }}
      >
        <input value={titel} onChange={(e) => setTitel(e.target.value)} maxLength={200} aria-label="Neuer Titel" autoFocus onKeyDown={(e) => e.key === 'Escape' && setBearbeiten(false)} />
        <button type="submit">Speichern</button>
        <button type="button" className="leise" onClick={() => setBearbeiten(false)}>
          Abbrechen
        </button>
        {fehler && <span className="fehler">{fehler}</span>}
      </form>
    );
  return (
    <div className="chat-titel">
      <h1>
        {c.angeheftet && <span title="Angeheftet">📌 </span>}
        {c.titel}
      </h1>
      <span className="chat-titel-knoepfe">
        <button
          type="button"
          className="klein"
          onClick={() => {
            setTitel(c.titel);
            setBearbeiten(true);
          }}
          title="Umbenennen"
          aria-label="Umbenennen"
        >
          ✏️
        </button>
        <button type="button" className="klein" onClick={() => void aendern({ angeheftet: !c.angeheftet })} title={c.angeheftet ? 'Nicht mehr anheften' : 'Anheften (steht immer oben)'} aria-label={c.angeheftet ? 'Lösen' : 'Anheften'} aria-pressed={!!c.angeheftet}>
          📌
        </button>
        <button type="button" className="klein" onClick={() => void aendern({ archiviert: !c.archiviert })} title={c.archiviert ? 'Aus dem Archiv holen' : 'Archivieren (verschwindet aus den Listen, eine neue Nachricht holt ihn zurück)'} aria-label={c.archiviert ? 'Aus dem Archiv holen' : 'Archivieren'}>
          {c.archiviert ? '📤' : '🗄️'}
        </button>
      </span>
      {c.archiviert && <span className="abzeichen">archiviert</span>}
      {fehler && <span className="fehler">{fehler}</span>}
    </div>
  );
}
