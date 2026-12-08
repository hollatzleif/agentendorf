import { afterAll, describe, expect, it, vi } from 'vitest';
import { Chess } from 'chess.js';
import {
  drohungen,
  einstufen,
  fesselungen,
  gabelVon,
  gegnerVarianten,
  gewinnchance,
  haengend,
  partieGenauigkeit,
  patzerChance,
  pgnSchreiben,
  sanDeutsch,
  stellungsFakten,
  tipps,
  uciInfoLesen,
  zugBeurteilen,
  zugWaehlen,
  UciEngine,
  type EngineAnalyse,
} from '@dorf/shared/schach';
import { ServerEngine } from '../src/schach/engine.js';
import { repertoireLesen } from '../src/schach/repertoire.js';

/** E279 – Schach-Kern: Fakten vom Code, Bewertung, Gegnerwahl, PGN und die echte Engine (Stockfish, Einzelkern). */

const SPRINGER_HAENGT = 'rnbqkbnr/ppp2ppp/3p4/4N3/4P3/8/PPPP1PPP/RNBQKB1R b KQkq - 0 3';
const SCHAEFERMATT_DROHT = 'r1bqkbnr/pppp1ppp/2n5/4p3/2B1P3/5Q2/PPPP1PPP/RNB1K1NR b KQkq - 3 3';
const GABEL = 'r3k3/2N5/8/8/8/8/8/4K3 b - - 0 1';
const FESSELUNG = '4k3/8/8/8/1b6/8/3N4/4K3 w - - 0 1';

describe('Fakten vom Code', () => {
  it('erkennt eine ungedeckte, angegriffene Figur', () => {
    const c = new Chess(SPRINGER_HAENGT);
    expect(haengend(c, 'w')).toEqual([expect.objectContaining({ feld: 'e5', figur: 'n', verteidigt: false })]);
    expect(stellungsFakten(SPRINGER_HAENGT).haengend.w.some((h) => h.feld === 'e5')).toBe(true);
  });

  it('findet die Matt-Drohung Dxf7#', () => {
    const d = drohungen(new Chess(SCHAEFERMATT_DROHT));
    expect(d[0]).toMatchObject({ art: 'matt', uci: 'f3f7' });
    expect(d[0]!.text).toContain('Dxf7#');
  });

  it('erkennt Gabel und Fesselung', () => {
    expect(gabelVon(new Chess(GABEL), 'c7')).toBeTruthy();
    expect(fesselungen(new Chess(FESSELUNG), 'w')).toEqual([expect.objectContaining({ feld: 'd2', durch: expect.objectContaining({ feld: 'b4' }) })]);
  });

  it('schreibt Züge deutsch', () => {
    expect(sanDeutsch('Qxf7#')).toBe('Dxf7#');
    expect(sanDeutsch('Nbd2')).toBe('Sbd2');
    expect(sanDeutsch('exd8=Q+')).toBe('exd8=D+');
    expect(sanDeutsch('O-O')).toBe('O-O');
  });
});

describe('Bewertung', () => {
  it('Gewinnchance ist symmetrisch, Matt = 100', () => {
    expect(gewinnchance({ cp: 0 }, 'w')).toBeCloseTo(50, 5);
    expect(gewinnchance({ cp: 300 }, 'w') + gewinnchance({ cp: 300 }, 'b')).toBeCloseTo(100, 5);
    expect(gewinnchance({ matt: 2 }, 'w')).toBe(100);
    expect(gewinnchance({ matt: 2 }, 'b')).toBe(0);
  });

  it('stuft nach verlorener Gewinnchance ein', () => {
    expect(einstufen({ vorher: { cp: 0 }, nachher: { cp: 0 }, farbe: 'w', warBester: true })).toBe('bester');
    expect(einstufen({ vorher: { cp: 50 }, nachher: { cp: -600 }, farbe: 'w', warBester: false })).toBe('patzer');
    expect(einstufen({ vorher: { cp: 0 }, nachher: { matt: 1 }, farbe: 'b', warBester: false })).toBe('patzer');
  });

  it('liest UCI-Zeilen aus Sicht von Weiß und überspringt Schranken', () => {
    expect(uciInfoLesen('info depth 12 seldepth 18 multipv 1 score cp 35 nodes 1 pv e7e5 g1f3', 'b')).toMatchObject({ tiefe: 12, wert: { cp: -35 }, pv: ['e7e5', 'g1f3'] });
    expect(uciInfoLesen('info depth 12 multipv 1 score mate 2 pv f3f7', 'w')).toMatchObject({ wert: { matt: 2 } });
    expect(uciInfoLesen('info depth 12 multipv 1 score cp 35 lowerbound pv e7e5', 'w')?.grenze).toBe(true);
  });

  it('Genauigkeit: fehlerfrei = 100, sonst weniger', () => {
    expect(partieGenauigkeit([0, 0, 0])).toBeGreaterThan(99);
    expect(partieGenauigkeit([0, 30, 5])!).toBeLessThan(80);
    expect(partieGenauigkeit([])).toBeNull();
  });
});

describe('Gegner', () => {
  const analyse: EngineAnalyse = {
    fen: SCHAEFERMATT_DROHT,
    tiefe: 8,
    zeilen: [
      { zug: 'g8f6', wert: { cp: -20 }, pv: ['g8f6'] },
      { zug: 'd8f6', wert: { cp: 0 }, pv: ['d8f6'] },
      { zug: 'a7a6', wert: { matt: 1 }, pv: ['a7a6', 'f3f7'] },
    ],
  };

  it('ab 2000 immer der beste Zug', () => {
    expect(zugWaehlen(analyse, 2200, () => 0.99)).toBe('g8f6');
  });

  it('schwach: breiter suchen, manchmal patzen – stark: nie', () => {
    expect(gegnerVarianten(1000)).toBeGreaterThan(gegnerVarianten(1800));
    expect(patzerChance(1000)).toBeCloseTo(0.1, 5);
    expect(patzerChance(1600)).toBe(0);
    // Patzer-Wurf (0,01 < 0,1), dann gleichverteilt → letzter Kandidat
    const wuerfe = [0.01, 0.99];
    expect(zugWaehlen(analyse, 1000, () => wuerfe.shift()!)).toBe('a7a6');
    // ohne Patzer: Matt-Zulassen hat praktisch kein Gewicht
    let matt = 0;
    for (let i = 0; i < 200; i++) {
      const w = [0.5, i / 200];
      if (zugWaehlen(analyse, 1000, () => w.shift()!) === 'a7a6') matt++;
    }
    expect(matt).toBeLessThan(5);
  });
});

describe('PGN', () => {
  it('schreibt Urteile als NAG und Kommentar, liest im Repertoire Varianten', () => {
    const pgn = pgnSchreiben({
      kopf: { Event: 'Training', White: 'Leif', Black: 'Stockfish 1000' },
      zuege: [{ san: 'e4' }, { san: 'e5' }, { san: 'Qh5' }, { san: 'Nc6' }, { san: 'Bc4' }, { san: 'Nf6', einstufung: 'patzer', kommentar: 'Matt zugelassen' }, { san: 'Qxf7#' }],
      ergebnis: '1-0',
    });
    expect(pgn).toContain('[White "Leif"]');
    expect(pgn).toContain('Nf6 $4 {Matt zugelassen}');
    const c = new Chess();
    c.loadPgn(pgn);
    expect(c.isCheckmate()).toBe(true);

    const rep = repertoireLesen('[Event "Italienisch"]\n\n1. e4 e5 2. Nf3 Nc6 (2... d6 3. d4) 3. Bc4 *', 'w', 'weiss.pgn');
    expect(rep.fehler).toEqual([]);
    expect(rep.stellungen.map((s) => s.san)).toEqual(['e4', 'Nf3', 'd4', 'Bc4']);
    expect(rep.stellungen[0]!.linie).toBe('Italienisch');
    const kaputt = repertoireLesen('1. e4 e5 2. Ke3?? *', 'w', 'weiss.pgn');
    expect(kaputt.fehler[0]).toContain('Ke3');
  });
});

describe('echte Engine', () => {
  const engine = new ServerEngine({});
  afterAll(() => engine.beenden());

  it('verteidigt gegen das Schäfermatt und erkennt das Zulassen als Patzer', async () => {
    expect(engine.verfuegbar).toBe(true);
    const vorher = await engine.analysieren({ fen: SCHAEFERMATT_DROHT, tiefe: 12, multipv: 3 });
    expect(vorher.zeilen.length).toBe(3);
    expect(vorher.zeilen.map((z) => z.zug)).not.toContain('a7a6');
    const c = new Chess(SCHAEFERMATT_DROHT);
    c.move('a6');
    const nachher = await engine.analysieren({ fen: c.fen(), tiefe: 10, multipv: 1 });
    expect(nachher.zeilen[0]).toMatchObject({ zug: 'f3f7', wert: { matt: 1 } });
    const u = zugBeurteilen(SCHAEFERMATT_DROHT, 'a7a6', vorher, nachher)!;
    expect(u.einstufung).toBe('patzer');
    expect(u.motiv).toBe('matt_zugelassen');
    expect(u.antwort?.san).toBe('Qxf7#');
  }, 30_000);

  it('Tipps zum hängenden Springer: Material gewinnen, dann Figur, Feld, Zug', async () => {
    const a = await engine.analysieren({ fen: SPRINGER_HAENGT, tiefe: 12, multipv: 1 });
    expect(a.zeilen[0]!.zug).toBe('d6e5');
    const t = tipps(SPRINGER_HAENGT, a);
    expect(t.map((x) => x.stufe)).toEqual([1, 2, 3, 4]);
    expect(t[0]!.text).toContain('Material');
    expect(t[1]!.feld).toBe('d6');
    expect(t[3]!.text).toContain('dxe5');
  }, 30_000);
});

describe('E282: UciEngine bei Ausfall', () => {
  it('Worker-Fehler lehnt sofort ab (statt 30 s Stille), danach ist die Engine kaputt', async () => {
    const gesendet: string[] = [];
    const e = new UciEngine({ senden: (z) => gesendet.push(z), hoeren: () => {} });
    const p = e.analysieren({ fen: new Chess().fen(), tiefe: 5 });
    const p2 = e.analysieren({ fen: new Chess().fen(), tiefe: 5 });
    await new Promise((ok) => setTimeout(ok, 5));
    expect(gesendet).toContain('uci');
    e.fehlerMelden(new Error('Die Engine ist ausgefallen.'));
    await expect(p).rejects.toThrow('ausgefallen');
    await expect(p2).rejects.toThrow('ausgefallen');
    expect(e.kaputt).toBe(true);
    await expect(e.analysieren({ fen: new Chess().fen(), tiefe: 5 })).rejects.toThrow('ausgefallen');
  });

  it('abgelaufene Zeitgrenze macht die Engine kaputt (der Aufrufer startet neu)', async () => {
    vi.useFakeTimers();
    try {
      const e = new UciEngine({ senden: () => {}, hoeren: () => {} });
      const p = e.analysieren({ fen: new Chess().fen(), tiefe: 5 });
      const erwartet = expect(p).rejects.toThrow('antwortet nicht');
      await vi.advanceTimersByTimeAsync(31_000);
      await erwartet;
      expect(e.kaputt).toBe(true);
    } finally {
      vi.useRealTimers();
    }
  });

  it('Server-Engine: gestorbener Prozess wird gemeldet und frisch gestartet', async () => {
    const s = new ServerEngine({});
    try {
      expect((await s.analysieren({ fen: new Chess().fen(), tiefe: 4, multipv: 1 })).zeilen.length).toBe(1);
      (s as unknown as { kind: { kill(sig: string): void } }).kind.kill('SIGKILL');
      await new Promise((ok) => setTimeout(ok, 100));
      expect((await s.analysieren({ fen: new Chess().fen(), tiefe: 4, multipv: 1 })).zeilen.length).toBe(1);
    } finally {
      s.beenden();
    }
  });
});
