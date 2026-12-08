import { lazy, Suspense, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { Chess } from 'chess.js';
import type { DrawShape } from 'chessground/draw';
import type { Key } from 'chessground/types';
import {
  drohungen,
  EINSTUFUNG_TEXT,
  EINSTUFUNG_ZEICHEN,
  gegnerTiefe,
  STOCKFISH_ELO_MIN,
  gegnerVarianten,
  gewinnchanceWeiss,
  MAIA_STUFEN,
  partieGenauigkeit,
  sanDeutsch,
  tipps as tippsBerechnen,
  pvSan,
  uciZug,
  varianteText,
  wertText,
  zugBeurteilen,
  zugWaehlen,
  type EngineAnalyse,
  type SchachEinstellungen,
  type SchachEndspiel,
  type SchachErgebnis,
  type SchachGespeicherterZug,
  type SchachPartieInfo,
  type SchachPartieSpeichern,
  type SchachWert,
  type ZugUrteil,
} from '@dorf/shared/schach';
import { api } from '../api';
import { Brett } from './Brett';
import { analysieren, istAbgebrochen } from './engine';
import { Kurve } from './Kurve';
import { klangFuerZug, klangSpielen, tonAn, tonSetzen } from './klang';

const ChatSeite = lazy(() => import('../seiten/Chat').then((m) => ({ default: m.ChatSeite })));

/**
 * E279 – Spielen gegen den Computer mit Trainer: Urteil des Codes sofort nach jedem Zug, Tipps in 4 Stufen, „Was droht?“,
 * Lernmodus (nach Fehler/Patzer nochmal versuchen), Bewertungsleiste, Nachbesprechung mit Kurve. Die KI erklärt nur auf Klick.
 * E281: Endspiel-Training – Startstellung vorgegeben, Gegner = Endspiel-Datenbank (spielt perfekt).
 */
export type GegnerArt = 'stockfish' | 'maia' | 'datenbank';

interface Partie {
  id: string;
  farbe: 'w' | 'b';
  gegnerArt: GegnerArt;
  gegnerName: string;
  /** Stärke für Stockfish (Leifs Einstellung zum Start der Partie) */
  elo: number;
  maiaElo: number;
  startFen?: string;
  modus: 'spiel' | 'endspiel';
  titel?: string;
  zuege: SchachGespeicherterZug[];
  ergebnis: SchachErgebnis;
  grund?: string;
  gespeichert?: string;
}

const MERKER = 'schach-partie';
/** E282: Brettgröße je Gerät (Breite der Brett-Spalte in px; fehlt = Standard nach Bildschirmhöhe) */
const BRETT_MERKER = 'schach-brett-px';
const BRETT_MIN = 280;
const BRETT_MAX = 1400;
function brettLaden(): number | null {
  const n = Number(localStorage.getItem(BRETT_MERKER));
  return Number.isFinite(n) && n >= BRETT_MIN && n <= BRETT_MAX ? n : null;
}

/** Griff unten rechts am Brett: ziehen = Größe, Pfeiltasten = ±40 px, Doppelklick = Standard */
function BrettGriff({ px, setzen }: { px: number | null; setzen: (px: number | null) => void }) {
  const start = useRef<{ x: number; y: number; breite: number } | null>(null);
  const spalte = (e: HTMLElement) => e.closest('.schach-brett-spalte') as HTMLElement | null;
  const begrenzen = (n: number) => Math.round(Math.max(BRETT_MIN, Math.min(BRETT_MAX, n)));
  const merken = (n: number | null) => {
    if (n === null) localStorage.removeItem(BRETT_MERKER);
    else localStorage.setItem(BRETT_MERKER, String(n));
    setzen(n);
  };
  return (
    <button
      type="button"
      className="schach-griff"
      aria-label="Brettgröße ändern (ziehen oder Pfeiltasten, Doppelklick = Standard)"
      title="Ziehen = Brett größer/kleiner · Doppelklick = Standard"
      data-testid="schach-griff"
      onPointerDown={(e) => {
        const s = spalte(e.currentTarget);
        if (!s) return;
        e.preventDefault();
        e.currentTarget.setPointerCapture(e.pointerId);
        start.current = { x: e.clientX, y: e.clientY, breite: s.getBoundingClientRect().width };
      }}
      onPointerMove={(e) => {
        const st = start.current;
        if (!st) return;
        // diagonal ziehen: die größere Bewegung zählt (das Brett bleibt quadratisch)
        const d = Math.abs(e.clientX - st.x) >= Math.abs(e.clientY - st.y) ? e.clientX - st.x : e.clientY - st.y;
        setzen(begrenzen(st.breite + d));
      }}
      onPointerUp={(e) => {
        if (!start.current) return;
        start.current = null;
        const s = spalte(e.currentTarget);
        if (s) merken(begrenzen(s.getBoundingClientRect().width));
      }}
      onPointerCancel={() => (start.current = null)}
      onDoubleClick={() => merken(null)}
      onKeyDown={(e) => {
        const plus = e.key === 'ArrowRight' || e.key === 'ArrowDown' || e.key === '+' ? 40 : e.key === 'ArrowLeft' || e.key === 'ArrowUp' || e.key === '-' ? -40 : 0;
        if (!plus) return;
        e.preventDefault();
        const s = spalte(e.currentTarget);
        merken(begrenzen((px ?? s?.getBoundingClientRect().width ?? 560) + plus));
      }}
    >
      ⤡
    </button>
  );
}
const START = new Chess().fen();
/** E286: Tiefe 16, aber höchstens 1,5 s je Stellung (Handy); bei Fehler/Patzer einmal genauer nachrechnen */
const ANALYSE_TIEFE = 16;
const ANALYSE_MS = 1500;
const NACHRECHNEN = { tiefe: 18, ms: 4000 };

const neueId = () => (crypto.randomUUID?.() ?? `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`);
const fenNach = (z: SchachGespeicherterZug) => {
  const c = new Chess(z.fenVorher);
  c.move({ from: z.uci.slice(0, 2), to: z.uci.slice(2, 4), ...(z.uci[4] ? { promotion: z.uci[4] } : {}) });
  return c.fen();
};
const aktuelleFen = (p: Partie, bis = p.zuege.length) => (bis > 0 ? fenNach(p.zuege[bis - 1]!) : (p.startFen ?? START));

function ende(fen: string): { ergebnis: SchachErgebnis; grund: string } | null {
  const c = new Chess(fen);
  if (c.isCheckmate()) return { ergebnis: c.turn() === 'w' ? '0-1' : '1-0', grund: 'Matt' };
  if (c.isStalemate()) return { ergebnis: '1/2-1/2', grund: 'Patt' };
  if (c.isInsufficientMaterial()) return { ergebnis: '1/2-1/2', grund: 'zu wenig Material' };
  if (c.isThreefoldRepetition()) return { ergebnis: '1/2-1/2', grund: 'dreifache Wiederholung' };
  if (c.isDraw()) return { ergebnis: '1/2-1/2', grund: '50-Züge-Regel' };
  return null;
}

/** Wiederholung erkennt chess.js nur mit Verlauf – darum die ganze Partie nachspielen */
function endeMitVerlauf(p: Partie): { ergebnis: SchachErgebnis; grund: string } | null {
  const c = new Chess(p.startFen ?? START);
  for (const z of p.zuege) c.move({ from: z.uci.slice(0, 2), to: z.uci.slice(2, 4), ...(z.uci[4] ? { promotion: z.uci[4] } : {}) });
  if (c.isThreefoldRepetition()) return { ergebnis: '1/2-1/2', grund: 'dreifache Wiederholung' };
  return ende(c.fen());
}

function laden(): Partie | null {
  try {
    const p = JSON.parse(localStorage.getItem(MERKER) ?? 'null') as Partie | null;
    return p && Array.isArray(p.zuege) ? p : null;
  } catch {
    return null;
  }
}

export function ergebnisText(p: { ergebnis: SchachErgebnis; farbe: 'w' | 'b' }) {
  if (p.ergebnis === '*') return 'läuft';
  if (p.ergebnis === '1/2-1/2') return 'Remis';
  return (p.ergebnis === '1-0') === (p.farbe === 'w') ? 'Gewonnen' : 'Verloren';
}

export interface SpielStart {
  farbe: 'w' | 'b';
  gegnerArt?: GegnerArt;
  startFen?: string;
  titel?: string;
}

export function SpielAnsicht({ einstellungen, maiaDa, start, onGestartet }: { einstellungen: SchachEinstellungen; maiaDa: boolean; start?: SpielStart | null; onGestartet?: () => void }) {
  const qc = useQueryClient();
  const [partie, setPartieRoh] = useState<Partie | null>(() => laden());
  const ref = useRef(partie);
  const setPartie = useCallback((p: Partie | null) => {
    ref.current = p;
    setPartieRoh(p);
    if (p) localStorage.setItem(MERKER, JSON.stringify(p));
    else localStorage.removeItem(MERKER);
  }, []);
  const [analyse, setAnalyse] = useState<EngineAnalyse | null>(null);
  const [denkt, setDenkt] = useState(false);
  const [wartet, setWartet] = useState<ZugUrteil | null>(null);
  const [letztesUrteil, setLetztesUrteil] = useState<ZugUrteil | null>(null);
  const [tippStufe, setTippStufe] = useState(0);
  const [droht, setDroht] = useState(false);
  const [ansicht, setAnsicht] = useState<number | null>(null);
  const [fehler, setFehler] = useState('');
  // E282: „Nochmal versuchen“ nach einem Engine-Fehler – rechnet Analyse (und ggf. Gegnerzug) neu
  const [versuch, setVersuch] = useState(0);
  const [brettPx, setBrettPx] = useState<number | null>(brettLaden);
  const [chatId, setChatId] = useState<string | null>(null);
  const gestartet = useRef<SpielStart | null>(null);
  const [eroeffnung, setEroeffnung] = useState<{ id: string; name: string } | null>(null);

  // E283: Ton bei jedem neuen Zug (Leifs und des Gegners) und am Ende der Partie – nicht beim Laden/Zurücknehmen
  const vorigerStand = useRef<{ id: string; n: number; ergebnis: SchachErgebnis } | null>(partie ? { id: partie.id, n: partie.zuege.length, ergebnis: partie.ergebnis } : null);
  useEffect(() => {
    const vor = vorigerStand.current;
    vorigerStand.current = partie ? { id: partie.id, n: partie.zuege.length, ergebnis: partie.ergebnis } : null;
    if (!partie || vor?.id !== partie.id) return;
    let art = null as ReturnType<typeof klangFuerZug>;
    if (partie.zuege.length === vor.n + 1) {
      const z = partie.zuege[partie.zuege.length - 1]!;
      art = klangFuerZug(z.fenVorher, z.uci);
    }
    // Ende ohne Matt (Remis, Aufgabe, Zeit) – nach Matt kam die Fanfare schon mit dem Zug
    if (!art && vor.ergebnis === '*' && partie.ergebnis !== '*' && !new Chess(aktuelleFen(partie)).isCheckmate()) art = 'ende';
    klangSpielen(art);
  }, [partie]);

  const fen = partie ? aktuelleFen(partie) : START;
  const zeigeFen = partie && ansicht !== null ? aktuelleFen(partie, ansicht) : fen;
  const amZug = new Chess(fen).turn();
  const laeuft = !!partie && partie.ergebnis === '*';
  const leifDran = laeuft && amZug === partie!.farbe && !wartet && !denkt;

  const speichern = useMutation({
    mutationFn: (p: Partie) => {
      const body: SchachPartieSpeichern = {
        id: p.id,
        farbe: p.farbe,
        gegner: p.gegnerName,
        ergebnis: p.ergebnis,
        ...(p.grund ? { grund: p.grund } : {}),
        modus: p.modus,
        ...(p.startFen ? { startFen: p.startFen } : {}),
        zuege: p.zuege,
      };
      return api<SchachPartieInfo>(`/api/schach/partien/${encodeURIComponent(p.id)}`, { methode: 'PUT', body });
    },
    onSuccess: (info, p) => {
      if (ref.current?.id === p.id) setPartie({ ...ref.current, gespeichert: info.pfad });
      void qc.invalidateQueries({ queryKey: ['schach'] });
    },
    onError: (e) => setFehler(`Speichern ging nicht: ${(e as Error).message}`),
  });

  const beenden = useCallback(
    (p: Partie, e: { ergebnis: SchachErgebnis; grund: string }) => {
      const neu = { ...p, ergebnis: e.ergebnis, grund: e.grund };
      setPartie(neu);
      setAnsicht(null);
      if (neu.zuege.length) speichern.mutate(neu);
    },
    [setPartie, speichern],
  );

  // Stellung für Leif analysieren (Leiste, Tipps, Urteil)
  useEffect(() => {
    if (!partie) return;
    let aus = false;
    setTippStufe(0);
    setDroht(false);
    const f = aktuelleFen(partie);
    if (new Chess(f).isGameOver()) return setAnalyse(null);
    analysieren({ fen: f, tiefe: ANALYSE_TIEFE, ms: ANALYSE_MS, multipv: 3 })
      .then((a) => !aus && setAnalyse(a))
      .catch((e) => !aus && !istAbgebrochen(e) && setFehler((e as Error).message));
    return () => {
      aus = true;
    };
    // nur bei neuer Stellung (oder „Nochmal versuchen“)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [partie?.id, partie?.zuege.length, versuch]);

  // Eröffnungsname (Lichess-Masters) für die ersten 24 Halbzüge – der zuletzt bekannte bleibt stehen, Fehler still
  useEffect(() => {
    if (!partie || partie.startFen || partie.zuege.length === 0 || partie.zuege.length > 24) return;
    let aus = false;
    const id = partie.id;
    api<{ name: string | null }>(`/api/schach/eroeffnung?fen=${encodeURIComponent(aktuelleFen(partie))}`)
      .then((e) => !aus && e.name && setEroeffnung({ id, name: e.name }))
      .catch(() => undefined);
    return () => {
      aus = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [partie?.id, partie?.zuege.length]);

  const gegnerZiehen = useCallback(
    async (p: Partie) => {
      const f = aktuelleFen(p);
      if (new Chess(f).isGameOver()) return;
      setDenkt(true);
      const warten = new Promise((ok) => setTimeout(ok, 350));
      try {
        let uci: string | null = null;
        if (p.gegnerArt === 'maia') {
          try {
            uci = (await api<{ zug: string }>('/api/schach/maia', { body: { fen: f, elo: p.maiaElo } })).zug;
          } catch (e) {
            setFehler(`Maia: ${(e as Error).message} – Stockfish springt ein.`);
          }
        } else if (p.gegnerArt === 'datenbank') {
          try {
            uci = (await api<SchachEndspiel>(`/api/schach/endspiel?fen=${encodeURIComponent(f)}`)).zuege[0]?.uci ?? null;
          } catch (e) {
            setFehler(`Endspiel-Datenbank: ${(e as Error).message} – Stockfish springt ein.`);
          }
        }
        if (!uci) {
          const voll = p.gegnerArt !== 'stockfish';
          if (!voll && p.elo >= STOCKFISH_ELO_MIN) {
            // E287: ab 1320 begrenzt sich Stockfish selbst (geeichte Elo) – vorher eigene Näherung, spielte zu schwach
            uci = (await analysieren({ fen: f, staerke: p.elo })).zeilen[0]?.zug ?? null;
          } else {
            const a = await analysieren({ fen: f, tiefe: voll ? 18 : gegnerTiefe(p.elo), multipv: voll ? 1 : gegnerVarianten(p.elo) });
            uci = voll ? (a.zeilen[0]?.zug ?? null) : zugWaehlen(a, p.elo);
          }
        }
        await warten;
        if (!uci || ref.current?.id !== p.id || ref.current.zuege.length !== p.zuege.length) return;
        const m = uciZug(new Chess(f), uci);
        if (!m) throw new Error(`Ungültiger Zug vom Gegner (${uci}).`);
        const neu: Partie = { ...p, zuege: [...p.zuege, { san: m.san, uci, fenVorher: f, weissProzent: null }] };
        setPartie(neu);
        const e = endeMitVerlauf(neu);
        if (e) beenden(neu, e);
      } catch (e) {
        if (!istAbgebrochen(e)) setFehler((e as Error).message);
      } finally {
        setDenkt(false);
      }
    },
    [setPartie, beenden],
  );

  const neuePartie = useCallback(
    (s: SpielStart) => {
      const alt = ref.current;
      if (alt && alt.ergebnis === '*' && alt.zuege.length > 1 && !alt.gespeichert) speichern.mutate({ ...alt, grund: 'abgebrochen' });
      const art: GegnerArt = s.gegnerArt ?? (einstellungen.gegner === 'maia' && maiaDa ? 'maia' : 'stockfish');
      const p: Partie = {
        id: neueId(),
        farbe: s.farbe,
        gegnerArt: art,
        gegnerName: art === 'maia' ? `Maia ${einstellungen.maiaElo}` : art === 'datenbank' ? 'Endspiel-Datenbank' : `Stockfish ${einstellungen.elo}`,
        elo: einstellungen.elo,
        maiaElo: einstellungen.maiaElo,
        ...(s.startFen ? { startFen: s.startFen } : {}),
        modus: s.startFen ? 'endspiel' : 'spiel',
        ...(s.titel ? { titel: s.titel } : {}),
        zuege: [],
        ergebnis: '*',
      };
      setPartie(p);
      setWartet(null);
      setLetztesUrteil(null);
      setAnsicht(null);
      setFehler('');
      setChatId(null);
      if (new Chess(aktuelleFen(p)).turn() !== p.farbe) void gegnerZiehen(p);
    },
    [einstellungen, maiaDa, setPartie, gegnerZiehen, speichern],
  );

  // Start von außen (Endspiel-Trainer, „Nochmal gegen …“)
  useEffect(() => {
    if (!start || gestartet.current === start) return;
    gestartet.current = start;
    neuePartie(start);
    onGestartet?.();
  }, [start, neuePartie, onGestartet]);

  // nach Neuladen: ist der Gegner dran, weiterziehen
  useEffect(() => {
    const p = ref.current;
    if (p && p.ergebnis === '*' && new Chess(aktuelleFen(p)).turn() !== p.farbe) void gegnerZiehen(p);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const leifZieht = async (uci: string) => {
    const p = ref.current;
    if (!p || p.ergebnis !== '*') return;
    const fv = aktuelleFen(p);
    const c = new Chess(fv);
    const m = uciZug(c, uci);
    if (!m) return;
    setFehler('');
    setChatId(null);
    const zug: SchachGespeicherterZug = { san: m.san, uci, fenVorher: fv, weissProzent: null };
    let neu: Partie = { ...p, zuege: [...p.zuege, zug] };
    setPartie(neu);
    setDenkt(true);
    try {
      let vorher = analyse?.fen === new Chess(fv).fen() ? analyse : await analysieren({ fen: fv, tiefe: ANALYSE_TIEFE, ms: ANALYSE_MS, multipv: 3 }, true);
      let nachher = c.isGameOver() ? null : await analysieren({ fen: c.fen(), tiefe: ANALYSE_TIEFE, ms: ANALYSE_MS, multipv: 1 });
      let u = zugBeurteilen(fv, uci, vorher, nachher);
      // E286: Ein „Fehler“/„Patzer“ wird erst gezeigt, wenn eine tiefere Suche ihn bestätigt (flache Suchen irren sich hier am ehesten)
      if (u && (u.einstufung === 'fehler' || u.einstufung === 'patzer') && ref.current?.id === p.id) {
        vorher = await analysieren({ fen: fv, ...NACHRECHNEN, multipv: 3 });
        nachher = c.isGameOver() ? null : await analysieren({ fen: c.fen(), ...NACHRECHNEN, multipv: 1 });
        u = zugBeurteilen(fv, uci, vorher, nachher);
      }
      if (!u || ref.current?.id !== p.id) return;
      const mitUrteil: SchachGespeicherterZug = {
        ...zug,
        weissProzent: Math.round(gewinnchanceWeiss(u.nachher) * 10) / 10,
        urteil: { einstufung: u.einstufung, verlust: Math.round(u.verlust * 10) / 10, motiv: u.motiv, besterSan: u.bester?.san ?? null, besterUci: u.bester?.uci ?? null, text: u.text },
      };
      neu = { ...ref.current!, zuege: [...ref.current!.zuege.slice(0, -1), mitUrteil] };
      setPartie(neu);
      setLetztesUrteil(u);
      // E286: Bei Fehler/Patzer einordnen, wie verbreitet der Zug bei 1100ern ist (Maia) – kommt nach, hält das Spiel nicht auf
      if (maiaDa && (u.einstufung === 'fehler' || u.einstufung === 'patzer')) {
        const fertig = u;
        void api<{ anteil: number | null; haeufigster: { zug: string; p: number } | null }>('/api/schach/maia/anteil', { body: { fen: fv, elo: 1100, zug: uci } })
          .then((r) => {
            if (r.anteil === null) return;
            const h = r.haeufigster && r.haeufigster.zug !== uci ? (pvSan(fv, [r.haeufigster.zug])[0] ?? null) : null;
            const satz = ` Spieler um 1100 spielen hier zu ${r.anteil} % ${sanDeutsch(fertig.san)}${h && r.haeufigster ? `, am häufigsten ${sanDeutsch(h)} (${r.haeufigster.p} %)` : ''}${r.anteil >= 30 ? ' – ein typischer Fehler' : ''}.`;
            const ergaenzt = (x: ZugUrteil | null) => (x && x === fertig ? { ...x, text: x.text + satz } : x);
            setLetztesUrteil(ergaenzt);
            setWartet(ergaenzt);
          })
          .catch(() => undefined);
      }
      const e = endeMitVerlauf(neu);
      if (e) return beenden(neu, e);
      if (einstellungen.lernmodus && (u.einstufung === 'fehler' || u.einstufung === 'patzer')) {
        setWartet(u);
        return;
      }
    } catch (e) {
      if (!istAbgebrochen(e)) setFehler((e as Error).message);
    } finally {
      setDenkt(false);
    }
    const jetzt = ref.current;
    if (jetzt?.id !== p.id || jetzt.ergebnis !== '*') return;
    // E282: Matt/Patt/Remis erkennt der Code auch ohne Engine-Urteil (fiel die Engine aus, lief die Partie sonst weiter)
    const ende = endeMitVerlauf(jetzt);
    if (ende) return beenden(jetzt, ende);
    void gegnerZiehen(jetzt);
  };

  const nochmal = () => {
    const p = ref.current;
    if (!p) return;
    setWartet(null);
    setLetztesUrteil(null);
    setPartie({ ...p, zuege: p.zuege.slice(0, -1) });
  };
  const weiterspielen = () => {
    setWartet(null);
    if (ref.current) void gegnerZiehen(ref.current);
  };
  const zurueck = () => {
    const p = ref.current;
    if (!p || denkt) return;
    // bis wieder Leif am Zug ist (meist zwei Halbzüge)
    let n = p.zuege.length;
    do n--;
    while (n > 0 && new Chess(aktuelleFen(p, n)).turn() !== p.farbe);
    if (n < 0) return;
    setWartet(null);
    setLetztesUrteil(null);
    setPartie({ ...p, zuege: p.zuege.slice(0, Math.max(0, n)), ergebnis: '*' });
  };
  const aufgeben = () => {
    const p = ref.current;
    if (!p || p.ergebnis !== '*') return;
    beenden(p, { ergebnis: p.farbe === 'w' ? '0-1' : '1-0', grund: 'aufgegeben' });
  };

  const erklaeren = async (u: ZugUrteil, fenVorher: string) => {
    setFehler('');
    // E286: alle Fakten mitgeben (Schach, Bewertungen, beide Varianten, Motiv) – der Trainer formuliert nur
    const wert = (w: ZugUrteil['vorher']) => (w.matt !== undefined ? `Matt in ${Math.abs(w.matt)} für ${w.matt > 0 ? 'Weiß' : 'Schwarz'}` : `${(w.cp ?? 0) > 0 ? '+' : ''}${((w.cp ?? 0) / 100).toFixed(2)}`);
    const vor = new Chess(fenVorher);
    const nach = new Chess(fenVorher);
    uciZug(nach, u.uci);
    const frage = [
      `Stellung (FEN) vor meinem Zug: ${fenVorher}`,
      vor.inCheck() ? `Ich stand im Schach. Legale Züge waren nur: ${vor.moves().map(sanDeutsch).join(', ')}.` : '',
      `Ich habe ${sanDeutsch(u.san)} gespielt. Der Code sagt: ${u.text}`,
      `Bewertung (Weiß-Sicht) vorher ${wert(u.vorher)}, nachher ${wert(u.nachher)}; Gewinnchance für mich ${u.gewinnchanceVorher} % → ${u.gewinnchanceNachher} %.`,
      u.bester ? `Beste Variante laut Stockfish: ${varianteText(fenVorher, u.bester.pvSan)}` : '',
      u.antwort ? `Nach meinem Zug spielt Stockfish: ${varianteText(nach.fen(), u.antwort.pvSan)}` : '',
      u.motiv ? `Motiv (vom Code erkannt): ${u.motiv}` : '',
      'Erklär mir kurz und anschaulich, warum das (nicht) gut war und woran ich so etwas nächstes Mal erkenne. Nenne nur Züge aus diesen Varianten oder solche, die du mit schach_zug_pruefen geprüft hast.',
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

  // Pfeile: Tipp (ab Stufe 2), Drohungen, in der Nachbesprechung der beste Zug
  const tippListe = useMemo(() => (analyse && leifDran && analyse.fen === new Chess(fen).fen() ? tippsBerechnen(fen, analyse) : []), [analyse, fen, leifDran]);
  const drohListe = useMemo(() => (droht && leifDran ? drohungen(new Chess(fen)) : []), [droht, leifDran, fen]);
  const pfeile = useMemo<DrawShape[]>(() => {
    const s: DrawShape[] = [];
    if (ansicht !== null && partie) {
      const z = partie.zuege[ansicht];
      if (z?.urteil?.besterUci && z.urteil.einstufung !== 'bester') s.push({ orig: z.urteil.besterUci.slice(0, 2) as Key, dest: z.urteil.besterUci.slice(2, 4) as Key, brush: 'green' });
      return s;
    }
    const t = tippListe[tippStufe - 1];
    if (t?.pfeil && tippStufe >= 3) s.push({ orig: t.pfeil.von as Key, dest: t.pfeil.nach as Key, brush: 'green' });
    else if (t?.feld) s.push({ orig: t.feld as Key, brush: 'green' });
    for (const d of drohListe) s.push({ orig: d.uci.slice(0, 2) as Key, dest: d.uci.slice(2, 4) as Key, brush: 'red' });
    if (wartet?.antwort) s.push({ orig: wartet.antwort.uci.slice(0, 2) as Key, dest: wartet.antwort.uci.slice(2, 4) as Key, brush: 'red' });
    return s;
  }, [ansicht, partie, tippListe, tippStufe, drohListe, wartet]);

  const letzter = partie && (ansicht ?? partie.zuege.length) > 0 ? partie.zuege[(ansicht ?? partie.zuege.length) - 1] : null;
  const wert: SchachWert | null = ansicht === null ? (analyse?.zeilen[0]?.wert ?? null) : null;
  const weissProzent = ansicht !== null && partie ? (partie.zuege[ansicht - 1]?.weissProzent ?? 50) : wert ? gewinnchanceWeiss(wert) : 50;

  if (!partie) return <Startauswahl onStart={neuePartie} einstellungen={einstellungen} maiaDa={maiaDa} />;

  const leifZuege = partie.zuege.filter((z) => z.urteil);
  const genauigkeit = partieGenauigkeit(leifZuege.map((z) => z.urteil!.verlust));
  const momente = partie.zuege.map((z, i) => ({ z, i })).filter(({ z }) => z.urteil && (z.urteil.einstufung === 'fehler' || z.urteil.einstufung === 'patzer'));

  return (
    <div className="schach-spiel" data-testid="schach-spiel" style={brettPx ? ({ '--schach-brett': `${brettPx}px` } as React.CSSProperties) : undefined}>
      <div className="schach-brett-spalte">
        <p className="schach-gegner">
          <strong>{partie.gegnerName}</strong> {partie.titel && <span className="leise">· {partie.titel}</span>}
          {denkt && amZug !== partie.farbe && <span className="leise"> · denkt …</span>}
        </p>
        <div className="schach-mit-leiste">
          {einstellungen.leiste && (
            <div className="schach-leiste" title={wert ? wertText(wert) : ''} aria-label={`Gewinnchance Weiß ${Math.round(weissProzent)} %`} data-testid="schach-leiste">
              <div className="schach-leiste-weiss" style={{ height: `${partie.farbe === 'w' ? weissProzent : 100 - weissProzent}%`, ...(partie.farbe === 'b' ? { background: '#262421' } : {}) }} />
              <span className="schach-leiste-zahl">{wert ? wertText(wert) : ''}</span>
            </div>
          )}
          <Brett fen={zeigeFen} ausSicht={partie.farbe} ziehbar={ansicht === null && leifDran ? partie.farbe : null} letzterZug={letzter ? [letzter.uci.slice(0, 2), letzter.uci.slice(2, 4)] : null} pfeile={pfeile} onZug={(u) => void leifZieht(u)} />
          <BrettGriff px={brettPx} setzen={setBrettPx} />
        </div>
        <p className="schach-gegner">
          <strong>Du</strong> ({partie.farbe === 'w' ? 'Weiß' : 'Schwarz'}) {leifDran && <span className="leise">· du bist dran</span>}
        </p>
        {eroeffnung?.id === partie.id && (
          <p className="leise schach-eroeffnung" data-testid="schach-eroeffnung">
            📖 {eroeffnung.name}
          </p>
        )}
      </div>

      <div className="schach-seite">
        {fehler && (
          <p className="fehler" data-testid="schach-spielfehler">
            {fehler}{' '}
            {partie.ergebnis === '*' && !denkt && (
              <button
                type="button"
                className="klein"
                onClick={() => {
                  setFehler('');
                  setVersuch((v) => v + 1);
                  const p = ref.current;
                  if (p && p.ergebnis === '*' && new Chess(aktuelleFen(p)).turn() !== p.farbe) void gegnerZiehen(p);
                }}
                data-testid="schach-nochmal-versuchen"
              >
                Nochmal versuchen
              </button>
            )}
          </p>
        )}

        {wartet && (
          <div className={`karte schach-urteil ${wartet.einstufung}`} data-testid="schach-lernmodus">
            <p>
              <strong>
                {EINSTUFUNG_TEXT[wartet.einstufung]} {sanDeutsch(wartet.san)}
                {EINSTUFUNG_ZEICHEN[wartet.einstufung]}
              </strong>{' '}
              – {wartet.text}
            </p>
            <p className="knopfreihe">
              <button type="button" className="knopf haupt" onClick={nochmal} data-testid="schach-nochmal">
                ↶ Nochmal versuchen
              </button>
              <button type="button" className="knopf" onClick={weiterspielen}>
                Weiterspielen
              </button>
              <button type="button" className="knopf" onClick={() => void erklaeren(wartet, partie.zuege[partie.zuege.length - 1]!.fenVorher)}>
                💬 Erklär’s mir
              </button>
            </p>
          </div>
        )}

        {!wartet && letztesUrteil && einstellungen.urteilSofort && laeuft && (
          <div className={`karte schach-urteil ${letztesUrteil.einstufung}`} data-testid="schach-urteil">
            <p>
              <strong>
                {sanDeutsch(letztesUrteil.san)}
                {EINSTUFUNG_ZEICHEN[letztesUrteil.einstufung]} · {EINSTUFUNG_TEXT[letztesUrteil.einstufung]}
              </strong>
              {letztesUrteil.einstufung !== 'bester' && letztesUrteil.einstufung !== 'gut' && <> – {letztesUrteil.text}</>}
            </p>
            {letztesUrteil.einstufung !== 'bester' && letztesUrteil.einstufung !== 'gut' && (
              <button type="button" className="knopf klein" onClick={() => void erklaeren(letztesUrteil, partie.zuege.find((z) => z.san === letztesUrteil.san && z.urteil)?.fenVorher ?? fen)}>
                💬 Erklär’s mir
              </button>
            )}
          </div>
        )}

        {laeuft && !wartet && (
          <div className="karte schach-hilfe">
            <p className="knopfreihe">
              <button type="button" className="knopf" disabled={!leifDran || !tippListe.length || tippStufe >= 4} onClick={() => setTippStufe((s) => s + 1)} data-testid="schach-tipp">
                💡 Tipp {tippStufe ? `(${tippStufe}/4)` : ''}
              </button>
              <button type="button" className="knopf" disabled={!leifDran} onClick={() => setDroht((d) => !d)} data-testid="schach-droht">
                ⚠️ Was droht?
              </button>
              <button type="button" className="knopf" disabled={denkt || !partie.zuege.length} onClick={zurueck}>
                ↶ Zug zurück
              </button>
              <button type="button" className="knopf" onClick={aufgeben}>
                🏳️ Aufgeben
              </button>
            </p>
            {tippListe.slice(0, tippStufe).map((t) => (
              <p key={t.stufe} className="schach-tipp" data-testid={`schach-tipp-${t.stufe}`}>
                {t.text}
              </p>
            ))}
            {droht && (
              <p className="schach-tipp" data-testid="schach-drohungen">
                {drohListe.length ? drohListe.map((d) => d.text).join(' · ') : 'Gerade droht nichts Unmittelbares – Zeit, eine Figur zu verbessern.'}
              </p>
            )}
          </div>
        )}

        {!laeuft && (
          <div className="karte schach-ende" data-testid="schach-ende">
            <h3>
              {ergebnisText(partie)} {partie.grund && <span className="leise">({partie.grund})</span>}
            </h3>
            {genauigkeit !== null && (
              <p>
                Genauigkeit <strong>{genauigkeit.toLocaleString('de-AT', { maximumFractionDigits: 1 })} %</strong> · {leifZuege.filter((z) => z.urteil!.einstufung === 'ungenau').length} ungenau ·{' '}
                {leifZuege.filter((z) => z.urteil!.einstufung === 'fehler').length} Fehler · {leifZuege.filter((z) => z.urteil!.einstufung === 'patzer').length} Patzer
              </p>
            )}
            <Kurve zuege={partie.zuege} farbe={partie.farbe} aktiv={ansicht} onWahl={(i) => setAnsicht(i)} />
            {momente.length > 0 && (
              <>
                <h4>Wichtige Momente</h4>
                <ul className="schach-momente">
                  {momente.map(({ z, i }) => (
                    <li key={i}>
                      <button type="button" className={`linkknopf ${ansicht === i ? 'aktiv' : ''}`} onClick={() => setAnsicht(i)}>
                        {Math.floor(i / 2) + 1}. {sanDeutsch(z.san)}
                        {EINSTUFUNG_ZEICHEN[z.urteil!.einstufung]}
                      </button>{' '}
                      <span className="leise">{z.urteil!.text}</span>
                    </li>
                  ))}
                </ul>
              </>
            )}
            <p className="leise">{partie.gespeichert ? `Gespeichert: ${partie.gespeichert}` : speichern.isPending ? 'Speichere …' : ''}</p>
            <p className="knopfreihe">
              <button type="button" className="knopf haupt" onClick={() => neuePartie({ farbe: partie.farbe, gegnerArt: partie.gegnerArt, ...(partie.startFen ? { startFen: partie.startFen } : {}), ...(partie.titel ? { titel: partie.titel } : {}) })}>
                Nochmal
              </button>
              <button type="button" className="knopf" onClick={() => setPartie(null)}>
                Neue Partie …
              </button>
            </p>
          </div>
        )}

        <Zugliste zuege={partie.zuege} startFen={partie.startFen} ansicht={ansicht} onWahl={(i) => setAnsicht(i === partie.zuege.length ? null : i)} />
        {ansicht !== null && (
          <p className="knopfreihe">
            <button type="button" className="knopf klein" onClick={() => setAnsicht(Math.max(0, ansicht - 1))}>
              ◀
            </button>
            <button type="button" className="knopf klein" onClick={() => setAnsicht(ansicht + 1 >= partie.zuege.length ? null : ansicht + 1)}>
              ▶
            </button>
            <button type="button" className="knopf klein" onClick={() => setAnsicht(null)}>
              Zur aktuellen Stellung
            </button>
            {(() => {
              const z = partie.zuege[ansicht];
              return z?.urteil && z.urteil.einstufung !== 'bester' ? (
                <span className="leise">
                  {' '}
                  Hier: {sanDeutsch(z.san)} – besser war {z.urteil.besterSan ? sanDeutsch(z.urteil.besterSan) : '?'} (grüner Pfeil).
                </span>
              ) : null;
            })()}
          </p>
        )}
        {laeuft && partie.zuege.length === 0 && (
          <button type="button" className="knopf klein" onClick={() => setPartie(null)}>
            Andere Einstellungen …
          </button>
        )}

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

function Zugliste({ zuege, startFen, ansicht, onWahl }: { zuege: SchachGespeicherterZug[]; startFen?: string; ansicht: number | null; onWahl: (i: number) => void }) {
  const start = new Chess(startFen ?? START);
  const schwarzZuerst = start.turn() === 'b';
  const nr0 = start.moveNumber();
  const zeilen: { nr: number; w?: number; b?: number }[] = [];
  zuege.forEach((_, i) => {
    const halb = i + (schwarzZuerst ? 1 : 0);
    const nr = nr0 + Math.floor(halb / 2);
    let z = zeilen[zeilen.length - 1];
    if (!z || z.nr !== nr) zeilen.push((z = { nr }));
    if (halb % 2 === 0) z.w = i;
    else z.b = i;
  });
  const knopf = (i?: number) =>
    i === undefined ? (
      <span />
    ) : (
      <button type="button" className={`schach-zug ${ansicht === i + 1 || (ansicht === null && i === zuege.length - 1) ? 'aktiv' : ''} ${zuege[i]!.urteil?.einstufung ?? ''}`} onClick={() => onWahl(i + 1)}>
        {sanDeutsch(zuege[i]!.san)}
        {zuege[i]!.urteil ? EINSTUFUNG_ZEICHEN[zuege[i]!.urteil!.einstufung] : ''}
      </button>
    );
  if (!zuege.length) return null;
  return (
    <div className="schach-zugliste" data-testid="schach-zugliste">
      {zeilen.map((z) => (
        <div key={z.nr} className="schach-zugzeile">
          <span className="leise">{z.nr}.</span>
          {knopf(z.w)}
          {knopf(z.b)}
        </div>
      ))}
    </div>
  );
}

function Startauswahl({ onStart, einstellungen, maiaDa }: { onStart: (s: SpielStart) => void; einstellungen: SchachEinstellungen; maiaDa: boolean }) {
  const qc = useQueryClient();
  const setzen = useMutation({
    mutationFn: (teil: Partial<SchachEinstellungen>) => api<SchachEinstellungen>('/api/schach/einstellungen', { methode: 'PUT', body: teil }),
    onSuccess: (e) => qc.setQueryData(['schach', 'einstellungen'], e),
  });
  const e = einstellungen;
  const zufall = () => (Math.random() < 0.5 ? 'w' : 'b');
  return (
    <div className="karte schach-start" data-testid="schach-start">
      <h3>Neue Partie</h3>
      <div className="schach-optionen">
        <label>
          Gegner{' '}
          <select value={e.gegner === 'maia' && maiaDa ? 'maia' : 'stockfish'} onChange={(x) => setzen.mutate({ gegner: x.target.value as 'stockfish' | 'maia' })} data-testid="schach-gegnerwahl">
            <option value="stockfish">Stockfish (angepasst)</option>
            <option value="maia" disabled={!maiaDa}>
              Maia – spielt wie ein Mensch{maiaDa ? '' : ' (kommt mit dem Deploy)'}
            </option>
          </select>
        </label>
        {e.gegner === 'maia' && maiaDa ? (
          <label>
            Stärke{' '}
            <select value={e.maiaElo} onChange={(x) => setzen.mutate({ maiaElo: Number(x.target.value) })}>
              {MAIA_STUFEN.map((s) => (
                <option key={s} value={s}>
                  {s}
                </option>
              ))}
            </select>
          </label>
        ) : (
          <label>
            Stärke {e.elo >= STOCKFISH_ELO_MIN ? '' : '≈ '}
            <strong>{e.elo}</strong>
            <small className="leise" title="Ab 1320 begrenzt sich Stockfish selbst (geeichte Elo), darunter eine Näherung">
              {e.elo >= STOCKFISH_ELO_MIN ? ' geeicht' : ' angenähert'}
            </small>
            <input type="range" min={600} max={2800} step={50} value={e.elo} onChange={(x) => setzen.mutate({ elo: Number(x.target.value) })} data-testid="schach-elo" />
          </label>
        )}
        <label>
          <input type="checkbox" checked={e.lernmodus} onChange={(x) => setzen.mutate({ lernmodus: x.target.checked })} /> Lernmodus (nach Fehlern nochmal versuchen)
        </label>
        <label>
          <input type="checkbox" checked={e.urteilSofort} onChange={(x) => setzen.mutate({ urteilSofort: x.target.checked })} /> Urteil nach jedem Zug zeigen
        </label>
        <label>
          <input type="checkbox" checked={e.leiste} onChange={(x) => setzen.mutate({ leiste: x.target.checked })} /> Bewertungsleiste
        </label>
        <TonSchalter />
      </div>
      <p className="knopfreihe">
        <button type="button" className="knopf haupt" onClick={() => onStart({ farbe: 'w' })} data-testid="schach-start-weiss">
          ♔ Mit Weiß
        </button>
        <button type="button" className="knopf" onClick={() => onStart({ farbe: 'b' })} data-testid="schach-start-schwarz">
          ♚ Mit Schwarz
        </button>
        <button type="button" className="knopf" onClick={() => onStart({ farbe: zufall() })}>
          🎲 Zufällig
        </button>
      </p>
      <p className="leise">
        Stockfish spielt unter etwa 1300 nicht von selbst schwach genug – der Code wählt darum bewusst schwächere Züge (eine Näherung). Maia ist ein Netz, das auf
        Partien von Menschen deiner Stärke gelernt hat und deren typische Fehler macht.
      </p>
    </div>
  );
}


/** E283: Töne an/aus – je Gerät */
function TonSchalter() {
  const [an, setAn] = useState(tonAn);
  return (
    <label>
      <input
        type="checkbox"
        checked={an}
        onChange={(x) => {
          tonSetzen(x.target.checked);
          setAn(x.target.checked);
        }}
        data-testid="schach-ton"
      />{' '}
      Töne bei Zügen, Schach und Matt (dieses Gerät)
    </label>
  );
}
