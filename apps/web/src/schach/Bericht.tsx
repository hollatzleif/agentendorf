import { lazy, Suspense, useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { Chess } from 'chess.js';
import type { DrawShape } from 'chessground/draw';
import type { Key } from 'chessground/types';
import {
  BERICHT_KLASSEN,
  berichtZug,
  berichtZusammenfassen,
  chanceFuer,
  gewinnchanceWeiss,
  KLASSE_SCHLECHT,
  KLASSE_TEXT,
  KLASSE_ZEICHEN,
  PHASE_TEXT,
  sanDeutsch,
  uciZug,
  varianteText,
  wertText,
  zugBeurteilen,
  type BerichtKlasse,
  type EngineAnalyse,
  type SchachEroeffnung,
  type SchachGespeicherterZug,
  type SchachPartieBericht,
  type SchachWert,
} from '@dorf/shared/schach';
import { api } from '../api';
import { Brett } from './Brett';
import { analysieren, istAbgebrochen } from './engine';
import { Kurve } from './Kurve';

const ChatSeite = lazy(() => import('../seiten/Chat').then((m) => ({ default: m.ChatSeite })));

/**
 * E288 – Spielbericht: nach der Partie jede Stellung einmal gründlich rechnen (Browser-Stockfish), jeden Zug BEIDER Seiten
 * einstufen und erklären (bericht.ts, nur Fakten), Zug für Zug durchgehen, beste Variante abspielen, eigene Fehler
 * „nochmal versuchen“. Der fertige Bericht wird mit der Partie gespeichert (PGN mit Kommentaren).
 */
export interface BerichtPartie {
  id: string;
  farbe: 'w' | 'b';
  startFen?: string;
  zuege: SchachGespeicherterZug[];
  gegner: string;
  bericht?: SchachPartieBericht;
}

const START = new Chess().fen();
/** Gründlich, aber am Handy kürzer (ein Kern WebAssembly) */
function rechentiefe(): { tiefe: number; ms: number } {
  const klein = typeof matchMedia === 'function' && matchMedia('(max-width: 700px), (pointer: coarse)').matches;
  return klein ? { tiefe: 14, ms: 1000 } : { tiefe: 18, ms: 2000 };
}
const BUCH_MAX = 30;
const BUCH_PARTIEN = 3;

const fenNach = (z: SchachGespeicherterZug) => {
  const c = new Chess(z.fenVorher);
  uciZug(c, z.uci);
  return c.fen();
};
const farbeVon = (z: SchachGespeicherterZug) => new Chess(z.fenVorher).turn();

/** Bericht rechnen; ruft `zwischen` nach jedem fertigen Zug (für den Fortschritt) */
async function berichtRechnen(
  p: BerichtPartie,
  zwischen: (zuege: SchachGespeicherterZug[], fertig: number) => void,
  aus: { abbrechen: boolean },
): Promise<{ zuege: SchachGespeicherterZug[]; bericht: SchachPartieBericht } | null> {
  const n = p.zuege.length;
  const fens = [...p.zuege.map((z) => z.fenVorher), n ? fenNach(p.zuege[n - 1]!) : (p.startFen ?? START)];
  const { tiefe, ms } = rechentiefe();
  // Buchzüge: Meister-Datenbank (Lichess), nur bis zum ersten Zug, der dort nicht vorkommt
  const buch: boolean[] = [];
  let buchGeprueft = !p.startFen;
  if (!p.startFen) {
    for (let i = 0; i < Math.min(n, BUCH_MAX); i++) {
      if (aus.abbrechen) return null;
      try {
        const e = await api<SchachEroeffnung>(`/api/schach/eroeffnung?fen=${encodeURIComponent(fens[i]!)}`);
        const t = e.quelle === 'masters' ? e.zuege.find((x) => x.uci === p.zuege[i]!.uci) : undefined;
        if (!t || t.partien < BUCH_PARTIEN) break;
        buch[i] = true;
      } catch {
        buchGeprueft = false;
        break;
      }
    }
  }
  const zuege = p.zuege.map((z) => ({ ...z }));
  const analysen: (EngineAnalyse | null)[] = [];
  for (let i = 0; i <= n; i++) {
    if (aus.abbrechen) return null;
    const c = new Chess(fens[i]);
    if (c.isGameOver()) analysen[i] = null;
    else
      for (;;) {
        try {
          analysen[i] = await analysieren({ fen: fens[i]!, tiefe, ms, multipv: 3 });
          break;
        } catch (e) {
          // „Nochmal versuchen“ hat Vorrang und bricht die Warteschlange ab – dann diese Stellung neu anstellen
          if (!istAbgebrochen(e) || aus.abbrechen) throw e;
        }
      }
    if (i === 0) continue;
    const k = i - 1;
    const z = zuege[k]!;
    const vorher = analysen[k];
    if (!vorher) continue;
    const vorig = k > 0 ? zuege[k - 1]!.bericht : undefined;
    const vorigeAnalyse = k > 0 ? analysen[k - 1] : null;
    const b = berichtZug({
      fenVorher: z.fenVorher,
      uci: z.uci,
      vorher,
      nachher: analysen[i] ?? null,
      ich: p.farbe,
      buch: !!buch[k],
      vorigerVerlust: vorig?.verlust ?? null,
      chanceVorVorigem: vorigeAnalyse?.zeilen[0] ? chanceFuer(vorigeAnalyse.zeilen[0].wert, farbeVon(z)) : null,
    });
    if (b) zuege[k] = { ...z, weissProzent: Math.round(gewinnchanceWeiss(b.wert) * 10) / 10, bericht: b };
    zwischen(zuege.slice(), i);
  }
  const g = berichtZusammenfassen(zuege.filter((z) => z.bericht).map((z) => ({ farbe: farbeVon(z), bericht: z.bericht! })));
  return { zuege, bericht: { ...g, tiefe, buchGeprueft, erstellt: Date.now() } };
}

/** Abzeichen der Klasse auf dem Zielfeld (chessground customSvg, Feld = 100 × 100) */
const ABZEICHEN_FARBE: Record<BerichtKlasse, string> = {
  brillant: '#1baaa6',
  stark: '#5c8bb0',
  bester: '#81b64c',
  exzellent: '#81b64c',
  gut: '#95b776',
  buch: '#a88865',
  ungenau: '#e6a817',
  verpasst: '#dd6b4a',
  fehler: '#e58f2a',
  patzer: '#ca3431',
};
function abzeichen(klasse: BerichtKlasse, feld: string): DrawShape {
  const z = KLASSE_ZEICHEN[klasse] === '📖' ? 'B' : KLASSE_ZEICHEN[klasse];
  const gross = z.length > 1 ? 30 : 38;
  return {
    orig: feld as Key,
    customSvg: {
      html: `<g><circle cx="84" cy="16" r="19" fill="${ABZEICHEN_FARBE[klasse]}" stroke="#fff" stroke-width="3"/><text x="84" y="${16 + gross * 0.36}" text-anchor="middle" font-size="${gross}" font-weight="800" fill="#fff" font-family="system-ui, sans-serif">${z}</text></g>`,
    },
  };
}

export function BerichtAnsicht({ partie, auto, speichern, kopf, knoepfe, brettPx }: { partie: BerichtPartie; auto: boolean; speichern: (zuege: SchachGespeicherterZug[], bericht: SchachPartieBericht) => void; kopf: ReactNode; knoepfe?: ReactNode; brettPx?: number | null }) {
  const n = partie.zuege.length;
  const [zuege, setZuege] = useState(partie.zuege);
  const [idx, setIdx] = useState(n);
  const [lauf, setLauf] = useState<{ fertig: number; gesamt: number } | null>(null);
  const [fehler, setFehler] = useState('');
  const [variante, setVariante] = useState<number | null>(null);
  const [versuch, setVersuch] = useState<{ text: string; richtig: boolean | null } | null>(null);
  const [chatId, setChatId] = useState<string | null>(null);
  const abbruch = useRef<{ abbrechen: boolean } | null>(null);
  const bericht = partie.bericht;

  useEffect(() => setZuege(partie.zuege), [partie.zuege]);

  const starten = useCallback(async () => {
    if (abbruch.current) return;
    const aus = { abbrechen: false };
    abbruch.current = aus;
    setFehler('');
    setLauf({ fertig: 0, gesamt: n + 1 });
    try {
      const r = await berichtRechnen(partie, (z, fertig) => !aus.abbrechen && (setZuege(z), setLauf({ fertig, gesamt: n + 1 })), aus);
      if (r && !aus.abbrechen) {
        setZuege(r.zuege);
        speichern(r.zuege, r.bericht);
      }
    } catch (e) {
      if (!aus.abbrechen) setFehler(`Analyse ging nicht: ${(e as Error).message}`);
    } finally {
      if (abbruch.current === aus) abbruch.current = null;
      setLauf(null);
    }
  }, [partie, n, speichern]);

  // von selbst starten (einmal je Partie), beim Verlassen abbrechen
  useEffect(() => {
    if (auto && !partie.bericht && n > 0) void starten();
    return () => {
      if (abbruch.current) abbruch.current.abbrechen = true;
      abbruch.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [partie.id]);

  const z = idx > 0 ? zuege[idx - 1] : undefined;
  const b = z?.bericht;
  const ich = partie.farbe;
  const meins = z ? farbeVon(z) === ich : false;

  // Stellung auf dem Brett: Partie, Variante oder Versuch
  const varFen = useMemo(() => {
    if (variante === null || !z || !b) return null;
    const c = new Chess(z.fenVorher);
    for (const s of b.pvSan.slice(0, variante)) {
      try {
        c.move(s);
      } catch {
        break;
      }
    }
    return c.fen();
  }, [variante, z, b]);
  const fen = versuch && z ? z.fenVorher : (varFen ?? (z ? fenNach(z) : (partie.startFen ?? START)));
  const pfeile = useMemo<DrawShape[]>(() => {
    if (!z || variante !== null || versuch) return [];
    const s: DrawShape[] = [];
    if (b?.besterUci && b.besterUci !== z.uci && b.klasse !== 'buch') s.push({ orig: b.besterUci.slice(0, 2) as Key, dest: b.besterUci.slice(2, 4) as Key, brush: 'green' });
    if (b) s.push(abzeichen(b.klasse, z.uci.slice(2, 4)));
    return s;
  }, [z, b, variante, versuch]);
  const letzter: [string, string] | null = versuch ? null : variante !== null && b && variante > 0 ? (() => {
    const c = new Chess(z!.fenVorher);
    let m = null;
    for (const s of b.pvSan.slice(0, variante)) m = c.move(s);
    return m ? [m.from, m.to] : null;
  })() : z ? [z.uci.slice(0, 2), z.uci.slice(2, 4)] : null;

  // relativ über die Vorgänger-Funktion: schnelle Tastenfolgen (Pos1, →) lesen sonst einen veralteten Index
  const gehe = useCallback(
    (i: number | ((alt: number) => number)) => {
      setIdx((alt) => Math.max(0, Math.min(n, typeof i === 'function' ? i(alt) : i)));
      setVariante(null);
      setVersuch(null);
    },
    [n],
  );
  const naechsterFehler = useCallback(() => {
    for (let k = idx; k < n; k++) {
      const x = zuege[k]!;
      if (farbeVon(x) === ich && x.bericht && KLASSE_SCHLECHT.has(x.bericht.klasse)) return gehe(k + 1);
    }
    for (let k = 0; k < idx - 1; k++) {
      const x = zuege[k]!;
      if (farbeVon(x) === ich && x.bericht && KLASSE_SCHLECHT.has(x.bericht.klasse)) return gehe(k + 1);
    }
  }, [idx, n, zuege, ich, gehe]);

  // Tasten (E261: über das Register, nur solange der Bericht sichtbar ist)
  useEffect(() => {
    const f = (e: Event) => {
      const id = (e as CustomEvent<string>).detail;
      if (id === 'schach.vor') gehe((x) => x + 1);
      else if (id === 'schach.zurueck') gehe((x) => x - 1);
      else if (id === 'schach.anfang') gehe(0);
      else if (id === 'schach.ende') gehe(n);
      else if (id === 'schach.fehler') naechsterFehler();
    };
    window.addEventListener('dorf:befehl', f);
    return () => window.removeEventListener('dorf:befehl', f);
  }, [n, gehe, naechsterFehler]);

  const versuchZug = async (uci: string) => {
    if (!z) return;
    setVersuch({ text: 'Prüfe …', richtig: null });
    try {
      const vorher = await analysieren({ fen: z.fenVorher, tiefe: 16, ms: 1500, multipv: 3 }, true);
      const c = new Chess(z.fenVorher);
      uciZug(c, uci);
      const nachher = c.isGameOver() ? null : await analysieren({ fen: c.fen(), tiefe: 16, ms: 1500, multipv: 1 }, true);
      const u = zugBeurteilen(z.fenVorher, uci, vorher, nachher);
      if (!u) return setVersuch(null);
      const richtig = u.verlust < 5;
      setVersuch({ richtig, text: richtig ? `✓ ${sanDeutsch(u.san)} – richtig${u.einstufung === 'bester' ? ', der beste Zug' : ''}!` : `${sanDeutsch(u.san)} – ${u.text} Versuch es noch einmal.` });
    } catch (e) {
      if (!istAbgebrochen(e)) setVersuch({ text: (e as Error).message, richtig: null });
    }
  };

  const erklaeren = async () => {
    if (!z || !b) return;
    const wert = (w: SchachWert) => (w.matt !== undefined ? `Matt in ${Math.abs(w.matt)} für ${w.matt > 0 ? 'Weiß' : 'Schwarz'}` : wertText(w));
    const frage = [
      `Stellung (FEN) vor dem Zug: ${z.fenVorher}`,
      `${meins ? 'Ich habe' : 'Mein Gegner hat'} ${sanDeutsch(z.san)} gespielt. Der Code stuft ihn als „${KLASSE_TEXT[b.klasse]}“ ein: ${b.text}`,
      `Bewertung danach (Weiß-Sicht): ${wert(b.wert)}; Gewinnchance der ziehenden Seite danach ${Math.round(b.chance)} %, Verlust ${b.verlust} Prozentpunkte.`,
      b.pvSan.length ? `Beste Variante laut Stockfish: ${varianteText(z.fenVorher, b.pvSan)}` : '',
      'Erklär mir kurz und anschaulich, was an dem Zug gut oder schlecht ist und was ich daraus lernen kann. Nenne nur Züge aus dieser Variante oder solche, die du mit schach_zug_pruefen geprüft hast.',
    ]
      .filter(Boolean)
      .join('\n');
    try {
      const r = await api<{ chatId: string }>('/api/aktionen/starten', { body: { id: 'Schachhaus/trainer', eingaben: { frage } } });
      setChatId(r.chatId);
    } catch (e) {
      setFehler((e as Error).message);
    }
  };

  const zugNr = (k: number) => {
    const c = new Chess(zuege[k]!.fenVorher);
    return `${c.moveNumber()}${c.turn() === 'w' ? '.' : '…'}`;
  };
  const leiste = z?.bericht ? gewinnchanceWeiss(z.bericht.wert) : (z?.weissProzent ?? 50);
  const leisteWert = z?.bericht?.wert;

  return (
    <div className="schach-spiel schach-bericht" data-testid="schach-bericht" data-bereich="schach" style={brettPx ? ({ '--schach-brett': `${brettPx}px` } as React.CSSProperties) : undefined}>
      <div className="schach-brett-spalte">
        <p className="schach-gegner">
          <strong>{partie.gegner}</strong>
        </p>
        <div className="schach-mit-leiste">
          <div className="schach-leiste" title={leisteWert ? wertText(leisteWert) : ''} aria-label={`Gewinnchance Weiß ${Math.round(leiste)} %`}>
            <div className="schach-leiste-weiss" style={{ height: `${ich === 'w' ? leiste : 100 - leiste}%`, ...(ich === 'b' ? { background: '#262421' } : {}) }} />
            <span className="schach-leiste-zahl">{leisteWert ? wertText(leisteWert) : ''}</span>
          </div>
          <Brett fen={fen} ausSicht={ich} ziehbar={versuch && versuch.richtig !== true ? ich : null} letzterZug={letzter} pfeile={pfeile} onZug={(u) => void versuchZug(u)} />
        </div>
        <p className="schach-gegner">
          <strong>Du</strong> ({ich === 'w' ? 'Weiß' : 'Schwarz'})
        </p>
        <p className="knopfreihe schach-bericht-nav">
          <button type="button" className="knopf klein" onClick={() => gehe(0)} aria-label="Zum Anfang">
            ⏮
          </button>
          <button type="button" className="knopf klein" onClick={() => gehe(idx - 1)} aria-label="Voriger Zug" data-testid="schach-bericht-zurueck">
            ◀
          </button>
          <span className="leise">
            {idx}/{n}
          </span>
          <button type="button" className="knopf klein" onClick={() => gehe(idx + 1)} aria-label="Nächster Zug" data-testid="schach-bericht-vor">
            ▶
          </button>
          <button type="button" className="knopf klein" onClick={() => gehe(n)} aria-label="Zum Ende">
            ⏭
          </button>
          <button type="button" className="knopf klein" onClick={naechsterFehler} title="Taste F">
            Nächster Fehler
          </button>
        </p>
      </div>

      <div className="schach-seite">
        <div className="karte schach-ende" data-testid="schach-ende">
          {kopf}
          {lauf && (
            <div className="schach-bericht-lauf" data-testid="schach-bericht-lauf">
              <p>
                🔍 Analysiere die Partie … {lauf.fertig}/{lauf.gesamt} Stellungen{' '}
                <button
                  type="button"
                  className="knopf klein"
                  onClick={() => {
                    if (abbruch.current) abbruch.current.abbrechen = true;
                  }}
                >
                  Abbrechen
                </button>
              </p>
              <progress max={lauf.gesamt} value={lauf.fertig} />
            </div>
          )}
          {!lauf && !bericht && n > 0 && (
            <p>
              <button type="button" className="knopf haupt" onClick={() => void starten()} data-testid="schach-bericht-starten">
                🔍 Partie analysieren
              </button>{' '}
              <span className="leise">Jeder Zug beider Seiten wird bewertet und erklärt (dauert etwa {Math.max(1, Math.round(((n + 1) * rechentiefe().ms) / 60000))} min).</span>
            </p>
          )}
          {fehler && <p className="fehler">{fehler}</p>}
          {bericht && <Zusammenfassung bericht={bericht} ich={ich} gegner={partie.gegner} />}
          <Kurve zuege={zuege} farbe={ich} aktiv={idx > 0 ? idx - 1 : null} onWahl={gehe} />
          {knoepfe}
        </div>

        {z && (
          <div className={`karte schach-urteil ${b ? `klasse-${b.klasse}` : ''}`} data-testid="schach-bericht-zug">
            <p>
              <strong>
                {zugNr(idx - 1)} {sanDeutsch(z.san)}
                {b && KLASSE_ZEICHEN[b.klasse].length <= 2 && !['✓', '★'].includes(KLASSE_ZEICHEN[b.klasse]) ? KLASSE_ZEICHEN[b.klasse] : ''}
              </strong>{' '}
              <span className="leise">· {meins ? 'du' : partie.gegner}</span>
              {b && (
                <>
                  {' '}
                  · <span className={`schach-klasse klasse-${b.klasse}`}>{KLASSE_TEXT[b.klasse]}</span>
                </>
              )}
            </p>
            {b ? <p data-testid="schach-bericht-text">{b.text}</p> : <p className="leise">{lauf ? 'Wird noch analysiert …' : (z.urteil?.text ?? 'Noch nicht analysiert.')}</p>}
            {variante !== null && b && (
              <p className="schach-variante" data-testid="schach-variante">
                {varianteText(z.fenVorher, b.pvSan.slice(0, Math.max(1, variante)))}{' '}
                <span className="leise">
                  ({variante}/{b.pvSan.length})
                </span>
              </p>
            )}
            {versuch && (
              <p className={versuch.richtig ? 'erfolg' : ''} data-testid="schach-versuch">
                {versuch.text}
              </p>
            )}
            <p className="knopfreihe">
              {b && b.pvSan.length > 0 && variante === null && !versuch && (
                <button type="button" className="knopf klein" onClick={() => setVariante(1)} data-testid="schach-variante-zeigen">
                  ▶ Beste Variante zeigen
                </button>
              )}
              {variante !== null && b && (
                <>
                  <button type="button" className="knopf klein" onClick={() => setVariante(Math.max(0, variante - 1))}>
                    ◀
                  </button>
                  <button type="button" className="knopf klein" onClick={() => setVariante(Math.min(b.pvSan.length, variante + 1))}>
                    ▶
                  </button>
                  <button type="button" className="knopf klein" onClick={() => setVariante(null)}>
                    Zurück zur Partie
                  </button>
                </>
              )}
              {meins && b && KLASSE_SCHLECHT.has(b.klasse) && !versuch && variante === null && (
                <button type="button" className="knopf klein haupt" onClick={() => setVersuch({ text: `Du bist dran – finde einen besseren Zug als ${sanDeutsch(z.san)}.`, richtig: null })} data-testid="schach-bericht-nochmal">
                  ↶ Nochmal versuchen
                </button>
              )}
              {versuch && (
                <button type="button" className="knopf klein" onClick={() => setVersuch(null)}>
                  {versuch.richtig ? 'Weiter' : 'Lösung zeigen'}
                </button>
              )}
              {b && (
                <button type="button" className="knopf klein" onClick={() => void erklaeren()}>
                  💬 Erklär’s mir
                </button>
              )}
            </p>
          </div>
        )}

        <BerichtZugliste zuege={zuege} startFen={partie.startFen} idx={idx} onWahl={gehe} />

        {chatId && (
          <div className="karte schach-chat" data-testid="schach-chat">
            <Suspense fallback={<p className="leise">Trainer kommt …</p>}>
              <ChatSeite id={chatId} eingebettet />
            </Suspense>
          </div>
        )}
      </div>
    </div>
  );
}

/** Kopf: Genauigkeit beider Seiten, Anzahl je Klasse, Phasen */
function Zusammenfassung({ bericht, ich, gegner }: { bericht: SchachPartieBericht; ich: 'w' | 'b'; gegner: string }) {
  const du = ich;
  const er = ich === 'w' ? 'b' : 'w';
  const prozent = (x: number | null) => (x === null ? '–' : `${x.toLocaleString('de-AT', { maximumFractionDigits: 1 })} %`);
  const klassen = BERICHT_KLASSEN.filter((k) => bericht.zahlen[du][k] || bericht.zahlen[er][k] || ['bester', 'fehler', 'patzer'].includes(k));
  return (
    <div className="schach-bericht-kopf" data-testid="schach-bericht-kopf">
      <table className="tabelle schach-bericht-tabelle">
        <thead>
          <tr>
            <th />
            <th>Du</th>
            <th title={gegner}>{gegner}</th>
          </tr>
        </thead>
        <tbody>
          <tr className="genauigkeit">
            <th>Genauigkeit</th>
            <td className="zahl">
              <strong>{prozent(bericht.genauigkeit[du])}</strong>
            </td>
            <td className="zahl">{prozent(bericht.genauigkeit[er])}</td>
          </tr>
          {klassen.map((k) => (
            <tr key={k}>
              <th>
                <span className={`schach-klasse klasse-${k}`}>{KLASSE_ZEICHEN[k]}</span> {KLASSE_TEXT[k]}
              </th>
              <td className="zahl">{bericht.zahlen[du][k]}</td>
              <td className="zahl">{bericht.zahlen[er][k]}</td>
            </tr>
          ))}
          {(['eroeffnung', 'mittelspiel', 'endspiel'] as const)
            .filter((p) => bericht.phasen[du][p] !== null || bericht.phasen[er][p] !== null)
            .map((p) => (
              <tr key={p} className="phase">
                <th>{PHASE_TEXT[p]}</th>
                <td className="zahl">{prozent(bericht.phasen[du][p])}</td>
                <td className="zahl">{prozent(bericht.phasen[er][p])}</td>
              </tr>
            ))}
        </tbody>
      </table>
      <p className="leise">
        Stockfish, Tiefe {bericht.tiefe}
        {bericht.buchGeprueft ? ' · Buchzüge aus der Lichess-Meisterdatenbank' : ' · Buchzüge nicht geprüft (Datenbank nicht erreichbar)'}
      </p>
    </div>
  );
}

function BerichtZugliste({ zuege, startFen, idx, onWahl }: { zuege: SchachGespeicherterZug[]; startFen?: string; idx: number; onWahl: (i: number) => void }) {
  if (!zuege.length) return null;
  const start = new Chess(startFen ?? START);
  const schwarzZuerst = start.turn() === 'b';
  const nr0 = start.moveNumber();
  const zeilen: { nr: number; w?: number; b?: number }[] = [];
  zuege.forEach((_, i) => {
    const halb = i + (schwarzZuerst ? 1 : 0);
    const nr = nr0 + Math.floor(halb / 2);
    let zl = zeilen[zeilen.length - 1];
    if (!zl || zl.nr !== nr) zeilen.push((zl = { nr }));
    if (halb % 2 === 0) zl.w = i;
    else zl.b = i;
  });
  const knopf = (i?: number) => {
    if (i === undefined) return <span />;
    const x = zuege[i]!;
    const k = x.bericht?.klasse;
    return (
      <button type="button" className={`schach-zug ${idx === i + 1 ? 'aktiv' : ''} ${k ? `klasse-${k}` : ''}`} onClick={() => onWahl(i + 1)} title={k ? KLASSE_TEXT[k] : undefined}>
        {sanDeutsch(x.san)}
        {k && <span className={`schach-klasse klasse-${k}`}>{KLASSE_ZEICHEN[k]}</span>}
      </button>
    );
  };
  return (
    <div className="schach-zugliste" data-testid="schach-zugliste">
      {zeilen.map((zl) => (
        <div key={zl.nr} className="schach-zugzeile">
          <span className="leise">{zl.nr}.</span>
          {knopf(zl.w)}
          {knopf(zl.b)}
        </div>
      ))}
    </div>
  );
}
