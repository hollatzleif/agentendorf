// E296: Karten im Edge-Fenster – klein im Chat (antippen = groß auf die Bühne), groß auf der Bühne.
// Eine Karte speichert nur einen Verweis; gezeichnet wird live aus den bestehenden Schnittstellen.
import { lazy, Suspense, useEffect, useRef, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import {
  DIAGRAMM_FARBEN,
  WETTER_TEXT,
  type DiagrammReihe,
  type DorfStatus,
  type EdgeKarte,
  type EdgeKartenDaten,
  type KalenderAntwort,
  type SchreibtischAufgabe,
  type TodoInfo,
} from '@dorf/shared';
import { api, ApiFehler } from '../api';
import { Markdown } from '../komponenten/Markdown';
import { dauerText, useKirchturm } from '../komponenten/KirchturmUhr';
import { ort, tagPlus } from '../komponenten/MarktKalender';

const DateiAnsicht = lazy(() => import('../seiten/Bibliothek').then((m) => ({ default: m.DateiAnsicht })));
const ChatSeite = lazy(() => import('../seiten/Chat').then((m) => ({ default: m.ChatSeite })));
const Heute = lazy(() => import('../seiten/Heute').then((m) => ({ default: m.Heute })));
const KirchturmUhr = lazy(() => import('../komponenten/KirchturmUhr').then((m) => ({ default: m.KirchturmUhr })));
const NotenAnsicht = lazy(() => import('../komponenten/NotenAnsicht').then((m) => ({ default: m.NotenAnsicht })));
const SaxoDepot = lazy(() => import('../komponenten/SaxoDepot').then((m) => ({ default: m.SaxoDepot })));
const KartenLernen = lazy(() => import('../komponenten/KartenLernen').then((m) => ({ default: m.KartenLernen })));
const Freigaben = lazy(() => import('../komponenten/Freigaben').then((m) => ({ default: m.Freigaben })));

export const KARTEN_SYMBOL: Record<EdgeKartenDaten['art'], string> = {
  datei: '📄',
  tafel: '📝',
  kirchturm: '⏱️',
  todos: '✅',
  termine: '📅',
  heute: '☀️',
  wetter: '🌦️',
  diagramm: '📊',
  noten: '🎓',
  depot: '📈',
  karteikarten: '🗂️',
  freigaben: '🔔',
  aufgabe: '🏛️',
  chat: '💬',
};

const ENDE: SchreibtischAufgabe['status'][] = ['erledigt', 'beantwortet', 'abgelehnt', 'fehler'];
const AUFGABE_TEXT: Record<SchreibtischAufgabe['status'], string> = {
  neu: 'wartet auf den Bürgermeister',
  in_arbeit: 'in Arbeit',
  plan_wartet: 'Plan wartet auf dich',
  helfer_laufen: 'Helfer arbeiten',
  erledigt: 'erledigt',
  beantwortet: 'beantwortet',
  abgelehnt: 'abgelehnt',
  fehler: 'fehlgeschlagen',
};

export const aufgabeFertig = (s?: SchreibtischAufgabe['status']) => !!s && ENDE.includes(s);

export function useSchreibtisch() {
  return useQuery({ queryKey: ['schreibtisch'], queryFn: () => api<SchreibtischAufgabe[]>('/api/schreibtisch'), staleTime: 10_000 });
}

/** kurze Zeile unter dem Titel (klein im Chat) */
function useUntertitel(k: EdgeKarte): string {
  const st = useSchreibtisch();
  const d = k.daten;
  if (d.art === 'aufgabe') {
    const a = st.data?.find((x) => x.id === d.schreibtischId);
    return a ? AUFGABE_TEXT[a.status] : 'im Rathaus';
  }
  if (d.art === 'datei') return d.pfad.split('/').slice(-2).join('/') + (d.seite ? ` · S. ${d.seite}` : '');
  if (d.art === 'tafel') return d.text.replace(/[#*_`$>]/g, '').slice(0, 80);
  if (d.art === 'diagramm') return d.reihen.map((r) => r.name).join(' · ');
  return '';
}

export function KarteKlein({ k, aktiv, waehlen }: { k: EdgeKarte; aktiv: boolean; waehlen: () => void }) {
  const unter = useUntertitel(k);
  return (
    <button type="button" className={`edge-karte-klein${aktiv ? ' gewaehlt' : ''}`} onClick={waehlen} data-testid="edge-karte-klein" data-art={k.daten.art} title="Groß anzeigen">
      <span className="edge-karte-symbol" aria-hidden>
        {KARTEN_SYMBOL[k.daten.art]}
      </span>
      <span className="edge-karte-text">
        <strong>{k.titel}</strong>
        {unter && <small>{unter}</small>}
      </span>
      <span className="edge-karte-pfeil" aria-hidden>
        {aktiv ? '◉' : '›'}
      </span>
    </button>
  );
}

export function KarteGross({ k }: { k: EdgeKarte }) {
  return (
    <Suspense fallback={<p className="leise">Lade …</p>}>
      <Inhalt d={k.daten} />
    </Suspense>
  );
}

function Inhalt({ d }: { d: EdgeKartenDaten }) {
  switch (d.art) {
    case 'datei':
      return (
        <div className="edge-datei">
          {d.seite ? <p className="leise edge-seite-hinweis">Edgar meint Seite {d.seite}.</p> : null}
          <DateiAnsicht pfad={d.pfad} />
        </div>
      );
    case 'tafel':
      return (
        <div className="edge-tafel">
          <Markdown inhalt={d.text} pfad="" />
        </div>
      );
    case 'kirchturm':
      return (
        <>
          <UhrenGross />
          <details className="edge-mehr">
            <summary>Alle Uhren einstellen</summary>
            <KirchturmUhr />
          </details>
        </>
      );
    case 'todos':
      return <TodoListe filter={d.filter} projekt={d.projekt} />;
    case 'termine':
      return <TerminListe bereich={d.bereich} />;
    case 'heute':
      return <Heute />;
    case 'wetter':
      return <WetterGross />;
    case 'diagramm':
      return <Diagramm form={d.form} einheit={d.einheit} reihen={d.reihen} />;
    case 'noten':
      return <NotenAnsicht />;
    case 'depot':
      return <SaxoDepot />;
    case 'karteikarten':
      return <KartenLernen />;
    case 'freigaben':
      return <Freigaben />;
    case 'aufgabe':
      return <Aufgabe id={d.schreibtischId} chatId={d.chatId} />;
    case 'chat':
      return <ChatSeite id={d.chatId} eingebettet />;
  }
}

// ---- Uhren: laufende Timer, Pomodoro, nächster Wecker – groß und live ------------------------------------------
function UhrenGross() {
  const k = useKirchturm();
  const qc = useQueryClient();
  const [, setT] = useState(0);
  const z = k.data;
  const laeuft = !!z && (z.timer.some((t) => t.status === 'laeuft') || z.pomodoro.status === 'laeuft' || !!z.stoppuhr.start);
  useEffect(() => {
    if (!laeuft) return;
    const i = setInterval(() => setT((x) => x + 1), 250);
    return () => clearInterval(i);
  }, [laeuft]);
  if (!z) return <p className="leise">Lade Uhren …</p>;
  const jetzt = Date.now() + z.versatz;
  const rest = (ende: string | null, restMs: number | null) => (ende ? Date.parse(ende) - jetzt : (restMs ?? 0));
  const befehl = async (b: Record<string, unknown>) => {
    await api('/api/kirchturm', { body: b }).catch(() => undefined);
    await qc.invalidateQueries({ queryKey: ['kirchturm'] });
  };
  const timer = z.timer.filter((t) => t.status !== 'fertig');
  const wecker = z.wecker.filter((w) => w.aktiv && w.naechster).sort((a, b) => a.naechster!.localeCompare(b.naechster!));
  const leer = !timer.length && z.pomodoro.status === 'aus' && !z.stoppuhr.start && !wecker.length;
  return (
    <div className="edge-uhren">
      {timer.map((t) => (
        <div key={t.id} className={`edge-uhr${t.status === 'pause' ? ' pause' : ''}`} data-testid="edge-timer">
          <span className="edge-uhr-zahl">{dauerText(rest(t.ende, t.restMs))}</span>
          <span className="edge-uhr-name">
            {t.name || 'Timer'}
            {t.status === 'pause' ? ' · Pause' : ''}
          </span>
          <span className="edge-uhr-knoepfe">
            {t.status === 'laeuft' ? (
              <button type="button" onClick={() => befehl({ befehl: 'timer', id: t.id, aktion: 'pause' })}>
                Pause
              </button>
            ) : (
              <button type="button" onClick={() => befehl({ befehl: 'timer', id: t.id, aktion: 'weiter' })}>
                Weiter
              </button>
            )}
            <button type="button" onClick={() => befehl({ befehl: 'timer', id: t.id, aktion: 'loeschen' })}>
              Stopp
            </button>
          </span>
        </div>
      ))}
      {z.pomodoro.status !== 'aus' && (
        <div className="edge-uhr">
          <span className="edge-uhr-zahl">{dauerText(rest(z.pomodoro.ende, z.pomodoro.restMs))}</span>
          <span className="edge-uhr-name">
            🍅 {z.pomodoro.phase === 'arbeit' ? 'Fokus' : 'Pause'} · {z.pomodoro.erledigt} fertig
          </span>
        </div>
      )}
      {z.stoppuhr.start && (
        <div className="edge-uhr">
          <span className="edge-uhr-zahl">{dauerText(jetzt - Date.parse(z.stoppuhr.start) + z.stoppuhr.bisherMs)}</span>
          <span className="edge-uhr-name">Stoppuhr</span>
        </div>
      )}
      {wecker.slice(0, 3).map((w) => (
        <div key={w.id} className="edge-uhr klein">
          <span className="edge-uhr-zahl">⏰ {w.zeit}</span>
          <span className="edge-uhr-name">{w.name || 'Wecker'}</span>
        </div>
      ))}
      {leer && <p className="leise">Gerade läuft keine Uhr. Sag Edgar z. B. „Timer 10 Minuten Nudeln“.</p>}
    </div>
  );
}

// ---- To-dos mit Abhaken ---------------------------------------------------------------------------------------
function TodoListe({ filter, projekt }: { filter: 'heute' | 'offen' | 'wichtig' | 'projekt'; projekt?: string }) {
  const qc = useQueryClient();
  const q = useQuery({ queryKey: ['liste', 'todo'], queryFn: () => api<TodoInfo[]>('/api/todos') });
  const [fehler, setFehler] = useState('');
  const heute = ort(new Date().toISOString()).tag;
  const liste = (q.data ?? [])
    .filter((t) => !t.erledigt)
    .filter((t) =>
      filter === 'heute' ? (!!t.faellig && t.faellig <= heute) || !!t.wichtig : filter === 'wichtig' ? !!t.wichtig : filter === 'projekt' ? t.gruppe === projekt : true,
    )
    .sort((a, b) => Number(!!b.wichtig) - Number(!!a.wichtig) || (a.faellig ?? '9').localeCompare(b.faellig ?? '9'));
  const abhaken = async (t: TodoInfo) => {
    setFehler('');
    try {
      await api('/api/todos', { methode: 'PATCH', body: { pfad: t.pfad, basisVersion: t.version, erledigt: true } });
    } catch (e) {
      setFehler(e instanceof ApiFehler ? e.message : String(e));
    }
    await qc.invalidateQueries({ queryKey: ['liste', 'todo'] });
  };
  if (q.isPending) return <p className="leise">Lade To-dos …</p>;
  return (
    <div className="edge-liste">
      {fehler && <p className="fehler">{fehler}</p>}
      {!liste.length && <p className="leise">Nichts offen. 🎉</p>}
      <ul>
        {liste.map((t) => (
          <li key={t.pfad} data-testid="edge-todo">
            <button type="button" className="edge-haken" aria-label={`„${t.titel}“ abhaken`} onClick={() => abhaken(t)} />
            <span className="edge-liste-titel">
              {t.wichtig ? '⭐ ' : ''}
              {t.titel}
            </span>
            {t.faellig && <small className={t.faellig < heute ? 'edge-ueberfaellig' : ''}>{t.faellig === heute ? 'heute' : t.faellig < heute ? 'überfällig' : t.faellig.slice(5).split('-').reverse().join('.')}</small>}
          </li>
        ))}
      </ul>
    </div>
  );
}

// ---- Termine ----------------------------------------------------------------------------------------------------
function TerminListe({ bereich }: { bereich: 'heute' | 'morgen' | 'woche' }) {
  const heute = ort(new Date().toISOString()).tag;
  const ab = bereich === 'morgen' ? tagPlus(heute, 1) : heute;
  const bisTag = bereich === 'woche' ? tagPlus(heute, 7) : tagPlus(ab, 1);
  const von = new Date(Date.parse(`${ab}T00:00:00Z`) - 3 * 3600_000).toISOString();
  const bis = new Date(Date.parse(`${bisTag}T00:00:00Z`) + 3 * 3600_000).toISOString();
  const q = useQuery({ queryKey: ['kalender', von, bis], queryFn: () => api<KalenderAntwort>(`/api/kalender?von=${von}&bis=${bis}`) });
  if (q.isPending) return <p className="leise">Lade Termine …</p>;
  if (q.data?.modus === 'aus') return <p className="leise">Kein Kalender eingerichtet.</p>;
  const termine = (q.data?.termine ?? [])
    .map((t) => ({ t, tag: t.ganztags ? t.start : ort(t.start).tag, zeit: t.ganztags ? 'ganztags' : `${ort(t.start).zeit}–${ort(t.ende).zeit}` }))
    .filter((x) => x.tag >= ab && x.tag < bisTag)
    .sort((a, b) => a.tag.localeCompare(b.tag) || a.t.start.localeCompare(b.t.start));
  if (!termine.length) return <p className="leise">Keine Termine.</p>;
  let letzterTag = '';
  return (
    <div className="edge-liste edge-termine">
      {termine.map(({ t, tag, zeit }) => {
        const kopf = bereich === 'woche' && tag !== letzterTag;
        letzterTag = tag;
        return (
          <div key={t.id + t.start}>
            {kopf && <h4>{new Date(`${tag}T12:00:00Z`).toLocaleDateString('de-AT', { weekday: 'long', day: 'numeric', month: 'numeric' })}</h4>}
            <div className="edge-termin" data-testid="edge-termin">
              <span className="edge-termin-zeit">{zeit}</span>
              <span>
                <strong>{t.titel}</strong>
                {t.ort && <small> · {t.ort}</small>}
              </span>
            </div>
          </div>
        );
      })}
    </div>
  );
}

// ---- Wetter -----------------------------------------------------------------------------------------------------
function WetterGross() {
  const q = useQuery({ queryKey: ['dorf-status'], queryFn: () => api<DorfStatus>('/api/dorf/status'), refetchInterval: 60_000 });
  const w = q.data?.wetter;
  if (q.isPending) return <p className="leise">Lade Wetter …</p>;
  if (!w) return <p className="leise">Kein Wetter – der Wetterdienst antwortet gerade nicht.</p>;
  return (
    <div className="edge-wetter">
      <span className="edge-wetter-symbol" aria-hidden>
        {WETTER_TEXT[w.art].symbol}
      </span>
      <div>
        <div className="edge-wetter-temp">{Math.round(w.temperatur)}°</div>
        <div>
          {w.ort ?? 'Konstanz'} · {WETTER_TEXT[w.art].text}
        </div>
        <div className="leise">
          heute {Math.round(w.tag.min)}° bis {Math.round(w.tag.max)}°{w.tag.regen != null ? ` · Regen ${Math.round(w.tag.regen)} %` : ''}
        </div>
      </div>
    </div>
  );
}

// ---- Aufgabe im Rathaus -----------------------------------------------------------------------------------------
function Aufgabe({ id, chatId }: { id: string; chatId?: string }) {
  const st = useSchreibtisch();
  const a = st.data?.find((x) => x.id === id);
  const chat = chatId ?? a?.chatId;
  return (
    <div className="edge-aufgabe">
      <p className={`edge-aufgabe-status${aufgabeFertig(a?.status) ? ' fertig' : ''}`}>
        🏛️ {a ? `${a.titel} – ${AUFGABE_TEXT[a.status]}` : 'Aufgabe im Rathaus'}
      </p>
      {chat ? <ChatSeite id={chat} eingebettet /> : <p className="leise">Der Bürgermeister fängt gleich an …</p>}
    </div>
  );
}

// ---- Diagramm (eigenes SVG: dünne Linien/Balken, Legende ab zwei Reihen, Werte beim Zeigen) ----------------------
export function Diagramm({ form, einheit, reihen }: { form: 'balken' | 'linie'; einheit?: string; reihen: DiagrammReihe[] }) {
  const farben = DIAGRAMM_FARBEN[(document.documentElement.dataset.diagramme as keyof typeof DIAGRAMM_FARBEN) || 'standard'] ?? DIAGRAMM_FARBEN.standard;
  const [zeig, setZeig] = useState<{ x: number; y: number; text: string } | null>(null);
  // eigene Größe messen: Schrift und Linien bleiben in echten Pixeln, egal wie breit/hoch die Bühne ist
  const flaeche = useRef<HTMLDivElement>(null);
  const [mass, setMass] = useState({ b: 800, h: 320 });
  useEffect(() => {
    const el = flaeche.current;
    if (!el) return;
    const ro = new ResizeObserver(([e]) => {
      const r = e!.contentRect;
      if (r.width > 50 && r.height > 50) setMass({ b: Math.round(r.width), h: Math.round(r.height) });
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  const xs: string[] = [];
  for (const r of reihen) for (const w of r.werte) if (!xs.includes(w.x)) xs.push(w.x);
  const alle = reihen.flatMap((r) => r.werte.map((w) => w.y));
  if (!xs.length || !alle.length) return <p className="leise">Keine Werte.</p>;
  const min = Math.min(0, ...alle);
  const max = Math.max(0, ...alle);
  const B = mass.b;
  const H = mass.h;
  const L = 56;
  const U = 34;
  const O = 12;
  const breite = B - L - 10;
  const hoehe = H - U - O;
  const y = (v: number) => O + (max === min ? hoehe / 2 : ((max - v) / (max - min)) * hoehe);
  const schritt = breite / xs.length;
  const zahl = (v: number) => `${v.toLocaleString('de-AT', { maximumFractionDigits: 2 })}${einheit ? ` ${einheit}` : ''}`;
  const linien = [min, (min + max) / 2, max].filter((v, i, a) => a.indexOf(v) === i);
  const jedes = Math.max(1, Math.ceil(xs.length / Math.max(2, Math.floor(breite / 70))));
  return (
    <div className="edge-diagramm">
      {reihen.length > 1 && (
        <div className="edge-legende">
          {reihen.map((r, i) => (
            <span key={r.name}>
              <i style={{ background: farben[i % farben.length] }} />
              {r.name}
            </span>
          ))}
        </div>
      )}
      <div className="edge-diagramm-flaeche" ref={flaeche}>
      <svg viewBox={`0 0 ${B} ${H}`} width={B} height={H} role="img" aria-label={`Diagramm: ${reihen.map((r) => r.name).join(', ')}`} onMouseLeave={() => setZeig(null)}>
        {linien.map((v) => (
          <g key={v}>
            <line x1={L} x2={B - 10} y1={y(v)} y2={y(v)} className="edge-gitter" />
            <text x={L - 6} y={y(v) + 4} textAnchor="end" className="edge-achse">
              {v.toLocaleString('de-AT', { maximumFractionDigits: 1 })}
            </text>
          </g>
        ))}
        {xs.map((x, i) =>
          i % jedes === 0 ? (
            <text key={x} x={L + schritt * (i + 0.5)} y={H - 12} textAnchor="middle" className="edge-achse">
              {x}
            </text>
          ) : null,
        )}
        {reihen.map((r, ri) => {
          const f = farben[ri % farben.length];
          if (form === 'balken') {
            const bw = Math.max(2, (schritt - 6) / reihen.length - 2);
            return r.werte.map((w) => {
              const i = xs.indexOf(w.x);
              const x0 = L + schritt * i + 3 + ri * (bw + 2);
              const y0 = Math.min(y(w.y), y(0));
              const h = Math.max(1, Math.abs(y(w.y) - y(0)));
              return (
                <rect key={`${r.name}-${w.x}`} x={x0} y={y0} width={bw} height={h} rx={Math.min(4, bw / 2)} fill={f} onMouseEnter={() => setZeig({ x: x0 + bw / 2, y: y0, text: `${r.name} · ${w.x}: ${zahl(w.y)}` })} />
              );
            });
          }
          const punkte = r.werte.map((w) => ({ px: L + schritt * (xs.indexOf(w.x) + 0.5), py: y(w.y), w }));
          return (
            <g key={r.name}>
              <polyline points={punkte.map((p) => `${p.px},${p.py}`).join(' ')} fill="none" stroke={f} strokeWidth={2} strokeLinejoin="round" />
              {punkte.map((p) => (
                <circle key={p.w.x} cx={p.px} cy={p.py} r={10} fill="transparent" onMouseEnter={() => setZeig({ x: p.px, y: p.py, text: `${r.name} · ${p.w.x}: ${zahl(p.w.y)}` })} />
              ))}
              {punkte.length <= 24 && punkte.map((p) => <circle key={`p${p.w.x}`} cx={p.px} cy={p.py} r={4} fill={f} pointerEvents="none" />)}
            </g>
          );
        })}
        {zeig && (
          <g pointerEvents="none">
            <line x1={zeig.x} x2={zeig.x} y1={O} y2={H - U} className="edge-fadenkreuz" />
          </g>
        )}
      </svg>
      </div>
      <p className="edge-diagramm-wert" aria-live="polite">
        {zeig?.text ?? ' '}
      </p>
      <details className="edge-mehr">
        <summary>Als Tabelle</summary>
        <table>
          <thead>
            <tr>
              <th />
              {reihen.map((r) => (
                <th key={r.name}>{r.name}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {xs.map((x) => (
              <tr key={x}>
                <th>{x}</th>
                {reihen.map((r) => {
                  const w = r.werte.find((v) => v.x === x);
                  return <td key={r.name}>{w ? zahl(w.y) : '–'}</td>;
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </details>
    </div>
  );
}
