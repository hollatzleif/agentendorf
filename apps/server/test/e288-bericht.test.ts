import { describe, expect, it } from 'vitest';
import { Chess } from 'chess.js';
import { berichtZug, berichtZusammenfassen, satzPruefen, type EngineAnalyse } from '@dorf/shared/schach';

/**
 * E288: Spielbericht – jede Klasse hat eine feste Regel (Brillant = lohnendes Opfer, Stark = einziger guter Zug,
 * Verpasst = Fehler des Gegners nicht genutzt, Buch = Meister-Zug), Texte nennen nur Figuren, die wirklich dort stehen.
 */

const START = new Chess().fen();
const nach = (fen: string, uci: string) => {
  const c = new Chess(fen);
  c.move({ from: uci.slice(0, 2), to: uci.slice(2, 4) });
  return c.fen();
};
const analyse = (fen: string, zeilen: [string, number, string[]?][]): EngineAnalyse => ({
  fen,
  tiefe: 18,
  zeilen: zeilen.map(([zug, cp, pv]) => ({ zug, wert: { cp }, pv: pv ?? [zug] })),
});

// Läuferopfer auf h7 (Werte ausgedacht, Stellung echt): Lxh7+ Kxh7 Sg5+ – das Opfer lohnt sich
const GRIECHE = 'r1bq1rk1/pppn1ppp/4p3/3pP3/1b1P4/2NB1N2/PPP2PPP/R1BQK2R w KQ - 0 8';

describe('E288 – Klassen', () => {
  it('Opfer, das sich lohnt → Brillant (Figur und Feld im Text stimmen)', () => {
    const v = analyse(GRIECHE, [
      ['d3h7', 250, ['d3h7', 'g8h7', 'f3g5', 'h7g8', 'd1h5']],
      ['e1g1', 30],
    ]);
    const n = analyse(nach(GRIECHE, 'd3h7'), [['g8h7', 250, ['g8h7', 'f3g5', 'h7g8', 'd1h5']]]);
    const b = berichtZug({ fenVorher: GRIECHE, uci: 'd3h7', vorher: v, nachher: n, ich: 'w' })!;
    expect(b.klasse).toBe('brillant');
    expect(b.text).toContain('Opfer');
    expect(b.text).toContain('Läufer h7');
    expect(satzPruefen(b.text, [GRIECHE, nach(GRIECHE, 'd3h7')])).toBe(true);
  });

  it('Opfer, nach dem man schlechter steht → kein Brillant', () => {
    const v = analyse(GRIECHE, [['d3h7', -150, ['d3h7', 'g8h7']], ['e1g1', -160]]);
    const n = analyse(nach(GRIECHE, 'd3h7'), [['g8h7', -150, ['g8h7', 'f3g5']]]);
    expect(berichtZug({ fenVorher: GRIECHE, uci: 'd3h7', vorher: v, nachher: n, ich: 'w' })!.klasse).not.toBe('brillant');
  });

  it('einziger guter Zug → Stark; zwei gleich gute → Bester', () => {
    const n = analyse(nach(START, 'e2e4'), [['e7e5', 30]]);
    expect(berichtZug({ fenVorher: START, uci: 'e2e4', vorher: analyse(START, [['e2e4', 30], ['d2d4', -300]]), nachher: n, ich: 'w' })!.klasse).toBe('stark');
    expect(berichtZug({ fenVorher: START, uci: 'e2e4', vorher: analyse(START, [['e2e4', 30], ['d2d4', 25]]), nachher: n, ich: 'w' })!.klasse).toBe('bester');
  });

  it('knapp schwächer als der beste → Exzellent, Meister-Zug → Buch', () => {
    const v = analyse(START, [['e2e4', 30], ['d2d4', 15]]);
    const b = berichtZug({ fenVorher: START, uci: 'd2d4', vorher: v, nachher: analyse(nach(START, 'd2d4'), [['d7d5', 15]]), ich: 'w' })!;
    expect(b.klasse).toBe('exzellent');
    expect(b.text).toContain('Am stärksten war e4');
    expect(berichtZug({ fenVorher: START, uci: 'd2d4', vorher: v, nachher: analyse(nach(START, 'd2d4'), [['d7d5', 15]]), ich: 'w', buch: true })!.klasse).toBe('buch');
  });

  it('Fehler des Gegners nicht genutzt → Verpasst (eigener Zug) bzw. Erklärung aus Sicht des Gegners', () => {
    const v = analyse(START, [['e2e4', 500, ['e2e4', 'e7e5']], ['d2d4', 0]]);
    const n = analyse(nach(START, 'd2d4'), [['d7d5', 0, ['d7d5', 'c2c4']]]);
    const ich = berichtZug({ fenVorher: START, uci: 'd2d4', vorher: v, nachher: n, ich: 'w', vorigerVerlust: 25, chanceVorVorigem: 50 })!;
    expect(ich.klasse).toBe('verpasst');
    expect(ich.text).toContain('Verpasst');
    expect(ich.text).toContain('e4');
    // ohne vorigen Fehler bleibt es ein Patzer
    expect(berichtZug({ fenVorher: START, uci: 'd2d4', vorher: v, nachher: n, ich: 'w' })!.klasse).toBe('patzer');
    // Zug des Gegners: Text sagt, wie Leif jetzt weitermacht
    const gegner = berichtZug({ fenVorher: START, uci: 'd2d4', vorher: v, nachher: n, ich: 'b' })!;
    expect(gegner.klasse).toBe('patzer');
    expect(gegner.text).toContain('Jetzt bist du dran: d5');
  });

  it('Zusammenfassung: Genauigkeit je Seite und Phase, Buchzüge zählen nicht zur Genauigkeit', () => {
    const g = berichtZusammenfassen([
      { farbe: 'w', bericht: { klasse: 'buch', verlust: 30, phase: 'eroeffnung' } },
      { farbe: 'w', bericht: { klasse: 'bester', verlust: 0, phase: 'mittelspiel' } },
      { farbe: 'b', bericht: { klasse: 'patzer', verlust: 40, phase: 'mittelspiel' } },
      { farbe: 'b', bericht: { klasse: 'gut', verlust: 3, phase: 'endspiel' } },
    ]);
    expect(g.genauigkeit.w).toBe(100);
    expect(g.zahlen.w.buch).toBe(1);
    expect(g.zahlen.b.patzer).toBe(1);
    expect(g.phasen.w.eroeffnung).toBeNull();
    expect(g.phasen.b.mittelspiel).toBeLessThan(20);
    expect(g.genauigkeit.b).toBeGreaterThan(g.phasen.b.mittelspiel!);
  });
});
