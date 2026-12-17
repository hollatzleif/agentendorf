// E296: Das Edge-Fenster – Edgars Zuhause auf dem Corsair Xeneon Edge. Ein Fenster, ein Chat, eine Bühne.
// quer (2560 × 720): Status links · Chat · Bühne rechts groß. hochkant (720 × 2560): Status oben · Bühne · Chat · Eingabe unten.
// Die Lage folgt der Fensterform (?lage=quer|hochkant nur für Tests).
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { EDGE_DORF_NACHRICHT, WETTER_TEXT, type ChatDetail, type DorfStatus, type EdgeKarte, type EdgeStand, type KalenderAntwort, type WartetAuf } from '@dorf/shared';
import { api, ApiFehler } from '../api';
import { useLiveText } from '../live';
import { Markdown } from '../komponenten/Markdown';
import { DiktierKnopf } from '../komponenten/Diktat';
import { dauerText, useKirchturm } from '../komponenten/KirchturmUhr';
import { aufgabeFertig, KARTEN_SYMBOL, KarteGross, KarteKlein, useSchreibtisch } from './karten';
import { hauptfensterPfad, imHauptfensterOeffnen } from './fenster';
import { ort, tagPlus } from '../komponenten/MarktKalender';
import './edge.css';

type Lage = 'quer' | 'hochkant';

function lageAus(): Lage {
  const p = new URLSearchParams(location.search).get('lage');
  if (p === 'quer' || p === 'hochkant') return p;
  return window.innerWidth / Math.max(1, window.innerHeight) >= 1.4 ? 'quer' : 'hochkant';
}

function useLage(): Lage {
  const [l, setL] = useState<Lage>(lageAus);
  useEffect(() => {
    const f = () => setL(lageAus());
    window.addEventListener('resize', f);
    return () => window.removeEventListener('resize', f);
  }, []);
  return l;
}

/** Schnellknöpfe: zeigen sofort, ohne Edgar zu fragen (kostet nichts) */
const SCHNELL: { art: 'kirchturm' | 'todos' | 'termine' | 'heute' | 'wetter' | 'freigaben'; text: string }[] = [
  { art: 'kirchturm', text: 'Uhren' },
  { art: 'todos', text: 'To-dos' },
  { art: 'termine', text: 'Termine' },
  { art: 'heute', text: 'Mein Tag' },
  { art: 'wetter', text: 'Wetter' },
  { art: 'freigaben', text: 'Freigaben' },
];

export function EdgeSeite() {
  const lage = useLage();
  const qc = useQueryClient();
  const stand = useQuery({ queryKey: ['edge'], queryFn: () => api<EdgeStand>('/api/edge') });
  const s = stand.data;

  useEffect(() => {
    document.documentElement.dataset.edgeFenster = '1';
    return () => {
      delete document.documentElement.dataset.edgeFenster;
    };
  }, []);
  useEffect(() => {
    if (s?.name) document.title = `${s.name} · Edge`;
  }, [s?.name]);

  const buehne = s?.karten.find((k) => k.id === s.buehne) ?? null;
  const buehneSetzen = async (id: string | null) => {
    qc.setQueryData<EdgeStand>(['edge'], (alt) => (alt ? { ...alt, buehne: id } : alt));
    await api('/api/edge/buehne', { methode: 'PUT', body: { karte: id } }).catch(() => undefined);
    await qc.invalidateQueries({ queryKey: ['edge'] });
  };
  const zeigen = async (body: Record<string, unknown>) => {
    await api('/api/edge/karte', { body }).catch(() => undefined);
    await qc.invalidateQueries({ queryKey: ['edge'] });
  };

  if (stand.isError) return <div className="edge-fenster edge-fehler">Das Edge-Fenster lädt nicht: {String((stand.error as Error).message)}</div>;
  if (!s) return <div className="edge-fenster edge-laden">{'Edgar wacht auf …'}</div>;

  return (
    <div className="edge-fenster" data-lage={lage} data-testid="edge-fenster">
      <EdgeStatus stand={s} lage={lage} buehneSetzen={buehneSetzen} zeigen={zeigen} />
      <EdgeChat stand={s} buehneSetzen={buehneSetzen} zeigen={zeigen} />
      <section className="edge-buehne" aria-label="Bühne" data-testid="edge-buehne">
        {buehne ? (
          <>
            <header className="edge-buehne-kopf">
              <span aria-hidden>{KARTEN_SYMBOL[buehne.daten.art]}</span>
              <h2>{buehne.titel}</h2>
              {hauptfensterPfad(buehne.daten) && (
                <button type="button" className="edge-klein-knopf" onClick={() => imHauptfensterOeffnen(hauptfensterPfad(buehne.daten)!)} title="Im großen Fenster öffnen">
                  ↗ Im Hauptfenster
                </button>
              )}
              <button type="button" className="edge-klein-knopf" aria-label="Bühne leeren" onClick={() => buehneSetzen(null)}>
                ✕
              </button>
            </header>
            <div className="edge-buehne-inhalt" key={buehne.id}>
              <KarteGross k={buehne} />
            </div>
          </>
        ) : (
          <div className="edge-buehne-leer">
            <p className="edge-buehne-leer-gross">Hier zeigt {s.name} dir Dinge.</p>
            <p className="leise">„Zeig mir das Skript zu Statistik“ · „Timer 25 Minuten“ · „Was steht heute an?“ · „Lass das Rathaus die Mail an Jonas vorbereiten“</p>
          </div>
        )}
      </section>
    </div>
  );
}

// ---- Status: Uhrzeit, Edgar, Uhren, Wartendes, Rathaus-Aufgaben ------------------------------------------------
function EdgeStatus({ stand, lage, buehneSetzen, zeigen }: { stand: EdgeStand; lage: Lage; buehneSetzen: (id: string | null) => void; zeigen: (b: Record<string, unknown>) => void }) {
  const qc = useQueryClient();
  const [jetzt, setJetzt] = useState(() => Date.now());
  const k = useKirchturm();
  const wartet = useQuery({ queryKey: ['wartet'], queryFn: () => api<WartetAuf>('/api/wartet'), refetchInterval: 120_000 });
  const st = useSchreibtisch();
  const dorf = useQuery({ queryKey: ['dorf-status'], queryFn: () => api<DorfStatus>('/api/dorf/status'), refetchInterval: 60_000 });
  const wetter = dorf.data?.wetter;
  const heute = ort(new Date(jetzt).toISOString()).tag;
  const von = new Date(Date.parse(`${heute}T00:00:00Z`) - 3 * 3600_000).toISOString();
  const bis = new Date(Date.parse(`${tagPlus(heute, 1)}T00:00:00Z`) + 3 * 3600_000).toISOString();
  const kal = useQuery({ queryKey: ['kalender', von, bis], queryFn: () => api<KalenderAntwort>(`/api/kalender?von=${von}&bis=${bis}`), staleTime: 5 * 60_000 });
  const naechster = (kal.data?.termine ?? [])
    .filter((t) => !t.ganztags && Date.parse(t.ende) > jetzt && ort(t.start).tag === heute)
    .sort((a, b) => a.start.localeCompare(b.start))[0];
  const [menue, setMenue] = useState(false);
  // E308: Das Menü hängt am <body> und sitzt fest am Knopf – in der schmalen Status-Spalte (overflow, Glas-Filter)
  // wurde es sonst abgeschnitten (Leifs Edge bei wenig Höhe)
  const menueKnopf = useRef<HTMLButtonElement>(null);
  const [menueOrt, setMenueOrt] = useState<React.CSSProperties>({});
  const menueUmschalten = () => {
    const r = menueKnopf.current?.getBoundingClientRect();
    if (r)
      setMenueOrt(
        lage === 'quer'
          ? { left: Math.max(6, Math.min(r.left, window.innerWidth - 230)), bottom: Math.max(6, window.innerHeight - r.top + 6) }
          : { right: Math.max(6, window.innerWidth - r.right), top: r.bottom + 6 },
      );
    setMenue((m) => !m);
  };
  useEffect(() => {
    if (!menue) return;
    const zu = (e: PointerEvent) => {
      const z = e.target as Element | null;
      if (!z?.closest('.edge-menue') && !menueKnopf.current?.contains(z)) setMenue(false);
    };
    const taste = (e: KeyboardEvent) => e.key === 'Escape' && setMenue(false);
    window.addEventListener('pointerdown', zu);
    window.addEventListener('keydown', taste);
    window.addEventListener('resize', () => setMenue(false), { once: true });
    return () => {
      window.removeEventListener('pointerdown', zu);
      window.removeEventListener('keydown', taste);
    };
  }, [menue]);
  const z = k.data;
  const timerLaeuft = !!z && (z.timer.some((t) => t.status === 'laeuft') || z.pomodoro.status === 'laeuft');
  useEffect(() => {
    const i = setInterval(() => setJetzt(Date.now()), timerLaeuft ? 500 : 15_000);
    return () => clearInterval(i);
  }, [timerLaeuft]);
  const uhren = z
    ? [
        ...z.timer.filter((t) => t.status !== 'fertig').map((t) => ({ id: t.id, name: t.name || 'Timer', rest: t.ende ? Date.parse(t.ende) - (jetzt + z.versatz) : (t.restMs ?? 0), pause: t.status === 'pause' })),
        ...(z.pomodoro.status !== 'aus' ? [{ id: 'pomodoro', name: z.pomodoro.phase === 'arbeit' ? '🍅 Fokus' : '🍅 Pause', rest: z.pomodoro.ende ? Date.parse(z.pomodoro.ende) - (jetzt + z.versatz) : (z.pomodoro.restMs ?? 0), pause: z.pomodoro.status !== 'laeuft' }] : []),
      ]
    : [];
  const klingelt = (z?.klingelt.length ?? 0) > 0;
  const aufgaben = stand.karten
    .filter((x) => x.daten.art === 'aufgabe')
    .map((x) => ({ k: x, a: x.daten.art === 'aufgabe' ? st.data?.find((a) => a.id === (x.daten as { schreibtischId: string }).schreibtischId) : undefined }))
    .filter((x) => x.a && !aufgabeFertig(x.a.status));
  const zeit = new Date(jetzt).toLocaleTimeString('de-AT', { hour: '2-digit', minute: '2-digit', timeZone: 'Europe/Vienna' });
  const datum = new Date(jetzt).toLocaleDateString('de-AT', { weekday: lage === 'quer' ? 'long' : 'short', day: 'numeric', month: 'long', timeZone: 'Europe/Vienna' });
  const neu = async () => {
    setMenue(false);
    if (!confirm(`Mit ${stand.name} neu anfangen? Der bisherige Chat wird archiviert (Gedächtnis bleibt).`)) return;
    await api('/api/edge/neu', { body: {} }).catch(() => undefined);
    await qc.invalidateQueries({ queryKey: ['edge'] });
  };
  return (
    <header className="edge-status" data-testid="edge-status">
      <div className="edge-zeit">
        <strong>{zeit}</strong>
        <small>{datum}</small>
      </div>
      {wetter && (
        <button type="button" className="edge-chip" onClick={() => zeigen({ art: 'wetter' })} title={`Wetter in ${wetter.ort ?? 'Konstanz'}`}>
          {WETTER_TEXT[wetter.art].symbol} {Math.round(wetter.temperatur)}°
        </button>
      )}
      {naechster && (
        <button type="button" className="edge-chip" onClick={() => zeigen({ art: 'termine', bereich: 'heute' })} title="Nächster Termin heute" data-testid="edge-status-termin">
          📅 <span className="edge-chip-text">{Date.parse(naechster.start) <= jetzt ? 'jetzt' : ort(naechster.start).zeit} {naechster.titel}</span>
        </button>
      )}
      {klingelt && (
        <button type="button" className="edge-chip edge-klingelt" onClick={() => api('/api/kirchturm', { body: { befehl: 'alle_aus' } }).then(() => qc.invalidateQueries({ queryKey: ['kirchturm'] }))}>
          🔔 Klingelt – aus
        </button>
      )}
      {uhren.map((u) => (
        <button key={u.id} type="button" className={`edge-chip${u.pause ? ' pause' : ''}`} onClick={() => zeigen({ art: 'kirchturm' })} data-testid="edge-status-uhr">
          ⏱️ <span className="edge-chip-text"><b>{dauerText(u.rest)}</b> {u.name}</span>
        </button>
      ))}
      {(wartet.data?.gesamt ?? 0) > 0 && (
        <button type="button" className="edge-chip edge-wartet" onClick={() => zeigen({ art: 'freigaben' })} title="Wartet auf dich">
          ⏳ {wartet.data!.gesamt} wartet
        </button>
      )}
      {aufgaben.map(({ k: karte, a }) => (
        <button key={karte.id} type="button" className="edge-chip edge-rathaus" onClick={() => buehneSetzen(karte.id)} title="Aufgabe im Rathaus">
          🏛️ <span className="edge-chip-text">{a!.titel}</span>
        </button>
      ))}
      <span className="edge-status-luecke" />
      <div className="edge-menue-box">
        <button ref={menueKnopf} type="button" className="edge-klein-knopf" aria-haspopup="menu" aria-expanded={menue} onClick={menueUmschalten} aria-label="Menü">
          ⋯
        </button>
        {menue &&
          createPortal(
          <div className="edge-menue" role="menu" style={menueOrt} data-lage={lage}>
            <button type="button" role="menuitem" onClick={neu}>
              Neu anfangen
            </button>
            <button type="button" role="menuitem" onClick={() => (setMenue(false), imHauptfensterOeffnen(`/chats/${encodeURIComponent(stand.chatId)}`))}>
              Chat im Hauptfenster
            </button>
          </div>,
          document.querySelector('.edge-fenster') ?? document.body,
          )}
      </div>
    </header>
  );
}

// ---- Chat: Nachrichten und Karten nach Zeit, Live-Text, Eingabe ------------------------------------------------
type Eintrag =
  | { art: 'nachricht'; zeit: string; id: string; rolle: 'leif' | 'edgar' | 'dorf' | 'hinweis'; text: string }
  | { art: 'karte'; zeit: string; id: string; karte: EdgeKarte }
  | { art: 'wartend'; zeit: string; id: string; text: string };

/** E210: die Zusammenfassung ist fürs Protokoll – hier nie */
const ohneZusammenfassung = (t: string) => {
  const m = /^##\s*Zusammenfassung\s*$/m.exec(t);
  return (m ? t.slice(0, m.index) : t).trim();
};

function EdgeChat({ stand, buehneSetzen, zeigen }: { stand: EdgeStand; buehneSetzen: (id: string | null) => void; zeigen: (b: Record<string, unknown>) => void }) {
  const qc = useQueryClient();
  const chat = useQuery({ queryKey: ['chat', stand.chatId], queryFn: () => api<ChatDetail>(`/api/chats/${encodeURIComponent(stand.chatId)}`) });
  const lauf = chat.data?.laeufe.find((l) => l.status === 'laeuft' || l.status === 'wartend');
  const live = useLiveText(lauf?.status === 'laeuft' ? lauf.id : undefined);
  const [text, setText] = useState('');
  const [fehler, setFehler] = useState('');
  const [sendet, setSendet] = useState(false);
  const verlauf = useRef<HTMLDivElement>(null);
  const feld = useRef<HTMLTextAreaElement>(null);

  const eintraege = useMemo<Eintrag[]>(() => {
    const e: Eintrag[] = [];
    for (const n of chat.data?.nachrichten ?? []) {
      if (n.rolle === 'werkzeug') continue;
      const t = n.anzeige ?? n.text;
      if (n.rolle === 'nutzer' && t.startsWith(EDGE_DORF_NACHRICHT)) e.push({ art: 'nachricht', zeit: n.erstellt, id: `n${n.id}`, rolle: 'dorf', text: t.slice(EDGE_DORF_NACHRICHT.length).trim() });
      else if (n.rolle === 'nutzer') e.push({ art: 'nachricht', zeit: n.erstellt, id: `n${n.id}`, rolle: 'leif', text: t });
      else if (n.rolle === 'agent') {
        const rein = ohneZusammenfassung(t);
        if (rein) e.push({ art: 'nachricht', zeit: n.erstellt, id: `n${n.id}`, rolle: 'edgar', text: rein });
      } else e.push({ art: 'nachricht', zeit: n.erstellt, id: `n${n.id}`, rolle: 'hinweis', text: t });
    }
    for (const k of stand.karten) e.push({ art: 'karte', zeit: k.erstellt, id: `k${k.id}`, karte: k });
    for (const w of chat.data?.wartend ?? []) e.push({ art: 'wartend', zeit: w.erstellt, id: `w${w.id}`, text: w.text });
    return e.sort((a, b) => a.zeit.localeCompare(b.zeit));
  }, [chat.data, stand.karten]);

  // immer unten bleiben (wie ein Messenger)
  useLayoutEffect(() => {
    const v = verlauf.current;
    if (v) v.scrollTop = v.scrollHeight;
  }, [eintraege.length, live]);

  const senden = async () => {
    const t = text.trim();
    if (!t || sendet) return;
    setSendet(true);
    setFehler('');
    try {
      await api(`/api/chats/${encodeURIComponent(stand.chatId)}/nachricht`, { body: { text: t } });
      setText('');
      await qc.invalidateQueries({ queryKey: ['chat', stand.chatId] });
    } catch (e) {
      setFehler(e instanceof ApiFehler ? e.message : String(e));
    } finally {
      setSendet(false);
      feld.current?.focus();
    }
  };

  return (
    <section className="edge-chat" aria-label={`Chat mit ${stand.name}`}>
      <div className="edge-verlauf" ref={verlauf} data-testid="edge-verlauf">
        {!eintraege.length && (
          <div className="edge-hallo">
            <p>
              <strong>Hallo, ich bin {stand.name}.</strong> Über mich erreichst du das ganze Dorf – frag, sag, was ich zeigen soll, oder gib mir Arbeit fürs Rathaus.
            </p>
          </div>
        )}
        {eintraege.map((e) =>
          e.art === 'karte' ? (
            <div key={e.id} className="edge-zeile edge-zeile-karte">
              <KarteKlein k={e.karte} aktiv={stand.buehne === e.karte.id} waehlen={() => buehneSetzen(e.karte.id)} />
            </div>
          ) : e.art === 'wartend' ? (
            <div key={e.id} className="edge-zeile edge-leif edge-wartend" title="wird nach dem aktuellen Schritt übergeben">
              <div className="edge-blase">{e.text}</div>
            </div>
          ) : e.rolle === 'dorf' ? (
            <details key={e.id} className="edge-zeile edge-dorf">
              <summary>🏛️ {(e.text.split('\n')[0] ?? '').slice(0, 160)}</summary>
              <div className="edge-dorf-text">
                <Markdown inhalt={e.text} pfad="" />
              </div>
            </details>
          ) : e.rolle === 'hinweis' ? (
            <p key={e.id} className="edge-zeile edge-hinweis">
              {e.text}
            </p>
          ) : (
            <div key={e.id} className={`edge-zeile edge-${e.rolle}`} data-testid={e.rolle === 'edgar' ? 'edge-antwort' : 'edge-frage'}>
              <div className="edge-blase">{e.rolle === 'edgar' ? <Markdown inhalt={e.text} pfad="" /> : e.text}</div>
            </div>
          ),
        )}
        {lauf && (
          <div className="edge-zeile edge-edgar edge-denkt" data-testid="edge-denkt">
            <div className="edge-blase">{live ? <Markdown inhalt={ohneZusammenfassung(live)} pfad="" /> : <span className="edge-punkte">{stand.name} denkt</span>}</div>
          </div>
        )}
        {lauf?.status !== 'laeuft' && chat.data?.laeufe.at(-1)?.status === 'fehler' && (
          <p className="edge-zeile edge-hinweis fehler">Das hat nicht geklappt: {chat.data.laeufe.at(-1)?.fehler ?? 'unbekannter Fehler'}</p>
        )}
      </div>
      <div className="edge-schnell" role="toolbar" aria-label="Schnell zeigen">
        {SCHNELL.map((b) => (
          <button key={b.art} type="button" onClick={() => zeigen({ art: b.art })} data-testid={`edge-schnell-${b.art}`}>
            <span aria-hidden>{KARTEN_SYMBOL[b.art]}</span> {b.text}
          </button>
        ))}
      </div>
      <form
        className="edge-eingabe"
        onSubmit={(ev) => {
          ev.preventDefault();
          void senden();
        }}
      >
        <textarea
          ref={feld}
          value={text}
          onChange={(ev) => setText(ev.target.value)}
          onKeyDown={(ev) => {
            if (ev.key === 'Enter' && !ev.shiftKey && !ev.nativeEvent.isComposing) {
              ev.preventDefault();
              void senden();
            }
          }}
          rows={1}
          placeholder={`${stand.name} fragen …`}
          aria-label={`Nachricht an ${stand.name}`}
          data-testid="edge-feld"
        />
        <DiktierKnopf onText={(t) => setText((alt) => (alt ? `${alt} ${t}` : t))} onFehler={setFehler} />
        <button type="submit" className="edge-senden" disabled={!text.trim() || sendet} aria-label="Senden">
          ↑
        </button>
      </form>
      {fehler && <p className="fehler edge-eingabe-fehler">{fehler}</p>}
    </section>
  );
}

export default EdgeSeite;
