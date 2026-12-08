import { useMemo, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Chess } from 'chess.js';
import type { Key } from 'chessground/types';
import {
  EINSTUFUNG_ZEICHEN,
  MOTIV_TEXT,
  PHASE_TEXT,
  sanDeutsch,
  type FehlerMotiv,
  type SchachFehlerStatistik,
  type SchachPartieInfo,
  type SchachPartieSpeichern,
  type SchachRepertoire,
  type SchachRepertoireStellung,
} from '@dorf/shared/schach';
import { api } from '../api';
import { Brett } from './Brett';
import { Kurve } from './Kurve';
import { ergebnisText, type SpielStart } from './Spiel';

// ---- Fehlerkatalog (E280) -------------------------------------------------------------------------------

export function FehlerAnsicht({ onUeben }: { onUeben: (m: FehlerMotiv) => void }) {
  const f = useQuery({ queryKey: ['schach', 'fehler'], queryFn: () => api<SchachFehlerStatistik>('/api/schach/fehler') });
  const d = f.data;
  if (!d) return <p className="leise">Lade …</p>;
  if (!d.gesamt)
    return (
      <p className="karte leise" data-testid="schach-fehler-leer">
        Noch keine Fehler gesammelt. Jeder Fehler und Patzer aus deinen Partien landet hier – sortiert nach Motiv – und wird zum Rätsel.
      </p>
    );
  const max = Math.max(...d.nachMotiv.map((m) => m.anzahl));
  return (
    <div className="schach-fehler" data-testid="schach-fehler">
      <div className="karte">
        <p>
          {d.gesamt} Fehler und Patzer aus {d.partien} Partie{d.partien === 1 ? '' : 'n'}.
          {d.schwaechen.length > 0 && (
            <>
              {' '}
              Zuletzt am häufigsten: <strong>{d.schwaechen.map((m) => MOTIV_TEXT[m]).join(' und ')}</strong> – die Rätsel greifen das von selbst auf.
            </>
          )}
        </p>
        <table className="schach-balken">
          <tbody>
            {d.nachMotiv.map((m) => (
              <tr key={m.motiv}>
                <th scope="row">{MOTIV_TEXT[m.motiv]}</th>
                <td>
                  <span className="balken" style={{ width: `${(m.anzahl / max) * 100}%` }} />
                </td>
                <td className="zahl">
                  {m.anzahl} <span className="leise">({m.anteil} %)</span>
                </td>
                <td className="leise" title="letzte 30 Tage gegenüber den 30 davor">
                  {m.trend > 0 ? `↑ ${m.trend}` : m.trend < 0 ? `↓ ${-m.trend}` : '–'}
                </td>
                <td>
                  <button type="button" className="knopf klein" onClick={() => onUeben(m.motiv)}>
                    Üben
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        <p className="leise">Nach Phase: {d.nachPhase.map((p) => `${PHASE_TEXT[p.phase]} ${p.anzahl}`).join(' · ')}</p>
      </div>
      <h3>Zuletzt</h3>
      <ul className="schach-fehlerliste">
        {d.letzte.map((e) => (
          <li key={e.id}>
            <strong>
              {e.zugNr}. {sanDeutsch(e.gespielt)}
              {EINSTUFUNG_ZEICHEN[e.einstufung]}
            </strong>{' '}
            statt {sanDeutsch(e.bester)} · {MOTIV_TEXT[e.motiv]} <span className="leise">· {new Date(e.erstellt).toLocaleDateString('de-AT')}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}

// ---- Endspiele (E281) -----------------------------------------------------------------------------------

/** Standard-Endspiele – geprüft legal; die Endspiel-Datenbank spielt den Gegner perfekt */
export const ENDSPIELE: { titel: string; fen: string; farbe: 'w' | 'b'; ziel: string }[] = [
  { titel: 'König + Dame gegen König', fen: '8/8/8/4k3/8/8/8/3QK3 w - - 0 1', farbe: 'w', ziel: 'Setz matt – drängle den König mit der Dame an den Rand, dann hilft dein König.' },
  { titel: 'Treppenmatt mit zwei Türmen', fen: '8/8/8/4k3/8/8/8/R3K2R w - - 0 1', farbe: 'w', ziel: 'Setz matt – die Türme schieben sich abwechselnd Reihe um Reihe vor.' },
  { titel: 'König + Turm gegen König', fen: '8/8/8/4k3/8/8/8/R3K3 w - - 0 1', farbe: 'w', ziel: 'Setz matt – hier braucht der Turm deinen König (Opposition).' },
  { titel: 'Bauer durchbringen', fen: '4k3/8/4K3/4P3/8/8/8/8 w - - 0 1', farbe: 'w', ziel: 'Mach eine Dame – dein König steht vor dem Bauern, das gewinnt.' },
  { titel: 'Lucena-Stellung (Brücke bauen)', fen: '1K1k4/1P6/8/8/8/8/r7/2R5 w - - 0 1', farbe: 'w', ziel: 'Gewinne – bau die Brücke: Turm auf die 4. Reihe, dann mit dem König heraus.' },
  { titel: 'Philidor-Stellung (verteidigen)', fen: '4k3/8/r7/3KP3/8/8/8/7R b - - 0 1', farbe: 'b', ziel: 'Halte Remis – Turm auf der 6. Reihe, bis der Bauer zieht, dann von hinten Schach geben.' },
];

export function EndspielAnsicht({ onStart }: { onStart: (s: SpielStart) => void }) {
  return (
    <div className="schach-endspiele" data-testid="schach-endspiele">
      <p className="leise">Der Gegner spielt hier perfekt (Endspiel-Datenbank von Lichess). Wenn du es gegen ihn schaffst, sitzt es.</p>
      <div className="schach-karten">
        {ENDSPIELE.map((e) => (
          <button key={e.titel} type="button" className="karte schach-endspiel" onClick={() => onStart({ farbe: e.farbe, gegnerArt: 'datenbank', startFen: e.fen, titel: e.titel })}>
            <strong>{e.titel}</strong>
            <span className="leise">{e.ziel}</span>
          </button>
        ))}
      </div>
    </div>
  );
}

// ---- Repertoire (E281) ----------------------------------------------------------------------------------

export function RepertoireAnsicht() {
  const qc = useQueryClient();
  const rep = useQuery({ queryKey: ['schach', 'repertoire'], queryFn: () => api<SchachRepertoire>('/api/schach/repertoire') });
  const [jetzt] = useState(() => Date.now());
  const [geuebt, setGeuebt] = useState<Set<string>>(new Set());
  const offen = useMemo(() => (rep.data?.stellungen ?? []).filter((s) => (s.faellig === null || s.faellig <= jetzt) && !geuebt.has(s.id)), [rep.data, jetzt, geuebt]);
  const s = offen[0];
  if (!rep.data) return <p className="leise">Lade …</p>;
  const r = rep.data;
  return (
    <div data-testid="schach-repertoire">
      {r.fehler.length > 0 && (
        <div className="karte warnung">
          {r.fehler.map((f) => (
            <p key={f}>{f}</p>
          ))}
        </div>
      )}
      {!r.stellungen.length ? (
        <div className="karte">
          <p>Noch kein Repertoire. Leg deine Eröffnungen als PGN an – in Obsidian oder jedem Schachprogramm:</p>
          <ul>
            <li>
              <code>{r.pfad}weiss.pgn</code> – was du mit Weiß spielst
            </li>
            <li>
              <code>{r.pfad}schwarz.pgn</code> – deine Antworten mit Schwarz
            </li>
          </ul>
          <p className="leise">Varianten in Klammern sind erlaubt, z. B. „1. e4 e5 2. Nf3 Nc6 (2... d6 3. d4) 3. Bc4“. Jede Stellung, in der du am Zug bist, wird eine Karte.</p>
        </div>
      ) : s ? (
        <RepertoireKarte
          key={s.id}
          s={s}
          rest={offen.length}
          onFertig={() => {
            setGeuebt((g) => new Set(g).add(s.id));
            void qc.invalidateQueries({ queryKey: ['schach', 'repertoire'] });
          }}
        />
      ) : (
        <p className="karte" data-testid="schach-repertoire-fertig">
          Alles wiederholt ({r.stellungen.length} Stellungen). Die nächsten kommen, wenn sie fällig sind.
        </p>
      )}
    </div>
  );
}

function RepertoireKarte({ s, rest, onFertig }: { s: SchachRepertoireStellung; rest: number; onFertig: () => void }) {
  const [antwort, setAntwort] = useState<{ richtig: boolean; san: string } | null>(null);
  const melden = useMutation({ mutationFn: (richtig: boolean) => api(`/api/schach/repertoire/${s.id}`, { body: { richtig } }) });
  const zug = (uci: string) => {
    if (antwort) return;
    const m = new Chess(s.fen).moves({ verbose: true }).find((x) => x.from + x.to + (x.promotion ?? '') === uci);
    const richtig = uci === s.uci;
    setAntwort({ richtig, san: m?.san ?? uci });
    melden.mutate(richtig);
  };
  return (
    <div className="schach-spiel">
      <div className="schach-brett-spalte">
        <Brett fen={s.fen} ausSicht={s.farbe} ziehbar={antwort ? null : s.farbe} pfeile={antwort && !antwort.richtig ? [{ orig: s.uci.slice(0, 2) as Key, dest: s.uci.slice(2, 4) as Key, brush: 'green' }] : []} onZug={zug} />
      </div>
      <div className="schach-seite">
        <div className="karte">
          <p>
            <strong>{s.linie}</strong> <span className="leise">· noch {rest} fällig</span>
          </p>
          <p>Was spielst du hier?</p>
          {antwort && (
            <p className={antwort.richtig ? 'erfolg' : 'fehler'} data-testid="schach-repertoire-antwort">
              {antwort.richtig ? `Richtig – ${sanDeutsch(s.san)}.` : `Dein Repertoire sagt ${sanDeutsch(s.san)} (du: ${sanDeutsch(antwort.san)}).`}
            </p>
          )}
          {antwort && (
            <button type="button" className="knopf haupt" onClick={onFertig}>
              Weiter
            </button>
          )}
        </div>
      </div>
    </div>
  );
}

// ---- Partien (E279) -------------------------------------------------------------------------------------

export function PartienAnsicht() {
  const qc = useQueryClient();
  const liste = useQuery({ queryKey: ['schach', 'partien'], queryFn: () => api<SchachPartieInfo[]>('/api/schach/partien') });
  const [offen, setOffen] = useState<string | null>(() => new URLSearchParams(location.search).get('partie'));
  const loeschen = useMutation({
    mutationFn: (id: string) => api(`/api/schach/partien/${encodeURIComponent(id)}`, { methode: 'DELETE' }),
    onSuccess: () => {
      setOffen(null);
      void qc.invalidateQueries({ queryKey: ['schach'] });
    },
  });
  if (!liste.data) return <p className="leise">Lade …</p>;
  if (!liste.data.length) return <p className="karte leise">Noch keine Partien gespeichert.</p>;
  return (
    <div data-testid="schach-partien">
      {offen && <PartieRueckblick id={offen} onSchliessen={() => setOffen(null)} onLoeschen={() => window.confirm('Partie samt ihren Fehlern im Katalog löschen? Die PGN-Datei im Vault bleibt.') && loeschen.mutate(offen)} />}
      <table className="tabelle schach-partien">
        <thead>
          <tr>
            <th>Datum</th>
            <th>Gegner</th>
            <th>Ergebnis</th>
            <th>Genauigkeit</th>
            <th>Fehler · Patzer</th>
          </tr>
        </thead>
        <tbody>
          {liste.data.map((p) => (
            <tr key={p.id} className={offen === p.id ? 'aktiv' : ''} onClick={() => setOffen(p.id)} style={{ cursor: 'pointer' }}>
              <td>{new Date(p.erstellt).toLocaleString('de-AT', { dateStyle: 'short', timeStyle: 'short' })}</td>
              <td>
                {p.gegner} <span className="leise">({p.farbe === 'w' ? 'Weiß' : 'Schwarz'})</span>
              </td>
              <td>{ergebnisText(p)}</td>
              <td className="zahl">{p.genauigkeit !== null ? `${p.genauigkeit.toLocaleString('de-AT', { maximumFractionDigits: 1 })} %` : '–'}</td>
              <td className="zahl">
                {p.fehler} · {p.patzer}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function PartieRueckblick({ id, onSchliessen, onLoeschen }: { id: string; onSchliessen: () => void; onLoeschen: () => void }) {
  const p = useQuery({ queryKey: ['schach', 'partie', id], queryFn: () => api<SchachPartieSpeichern>(`/api/schach/partien/${encodeURIComponent(id)}`) });
  const [i, setI] = useState(0);
  const d = p.data;
  if (!d) return <p className="leise">Lade …</p>;
  const n = d.zuege.length;
  const bis = Math.min(i, n);
  const fen = bis > 0 ? (() => {
    const z = d.zuege[bis - 1]!;
    const c = new Chess(z.fenVorher);
    c.move({ from: z.uci.slice(0, 2), to: z.uci.slice(2, 4), ...(z.uci[4] ? { promotion: z.uci[4] } : {}) });
    return c.fen();
  })() : (d.startFen ?? new Chess().fen());
  const z = bis > 0 ? d.zuege[bis - 1] : null;
  return (
    <div className="schach-spiel karte">
      <div className="schach-brett-spalte">
        <Brett
          fen={fen}
          ausSicht={d.farbe}
          ziehbar={null}
          letzterZug={z ? [z.uci.slice(0, 2), z.uci.slice(2, 4)] : null}
          pfeile={z?.urteil?.besterUci && z.urteil.einstufung !== 'bester' ? [{ orig: z.urteil.besterUci.slice(0, 2) as Key, dest: z.urteil.besterUci.slice(2, 4) as Key, brush: 'green' }] : []}
        />
      </div>
      <div className="schach-seite">
        <p>
          <strong>{d.gegner}</strong> · {ergebnisText(d)} {d.grund && <span className="leise">({d.grund})</span>}
        </p>
        <Kurve zuege={d.zuege} farbe={d.farbe} aktiv={bis > 0 ? bis - 1 : null} onWahl={setI} />
        <p className="knopfreihe">
          <button type="button" className="knopf klein" onClick={() => setI(Math.max(0, bis - 1))}>
            ◀
          </button>
          <span className="leise">
            Zug {bis}/{n}
          </span>
          <button type="button" className="knopf klein" onClick={() => setI(Math.min(n, bis + 1))}>
            ▶
          </button>
        </p>
        {z?.urteil && <p>{z.urteil.text}</p>}
        <p className="knopfreihe">
          <button type="button" className="knopf" onClick={onSchliessen}>
            Schließen
          </button>
          <button type="button" className="knopf" onClick={onLoeschen}>
            Löschen
          </button>
        </p>
      </div>
    </div>
  );
}
