import { describe, expect, it } from 'vitest';
import { Chess } from 'chess.js';
import { materialNachPv, satzPruefen, schachHinweis, zugBeurteilen, type EngineAnalyse } from '@dorf/shared/schach';
import { cookieAus, ORIGIN, testDorf } from './hilfen.js';
import { passwortSetzen } from '../src/auth/passwort.js';

/**
 * E286: Erklärungen nachprüfbar richtig – Schach wird erwähnt (mit den Abwehrzügen aus chess.js), Motive nur, wenn die
 * Engine-Variante sie bestätigt, Figuren im Satz müssen auf ihrem Feld stehen; Maia-Anteil über die API.
 */

/** Leifs Stellung vom 08.12.: Läufer c5 gibt Schach, Weiß spielte e3, besser war d4 (Werte von Stockfish, Tiefe 18) */
const LEIF = 'r1b1k1nr/ppp2ppp/4pq2/2bpn3/5P2/6P1/PPPPP1BP/RNBQNRK1 w kq - 0 6';
const vorher: EngineAnalyse = {
  fen: LEIF,
  tiefe: 18,
  zeilen: [
    { zug: 'd2d4', wert: { cp: 533 }, pv: ['d2d4', 'e5c4', 'd4c5', 'c4b2', 'd1d2', 'b2a4', 'c2c3', 'h7h5'] },
    { zug: 'e2e3', wert: { cp: 98 }, pv: ['e2e3', 'e5c4', 'd2d4', 'c5e7', 'b1c3', 'c7c6', 'b2b3', 'c4d6'] },
    { zug: 'g1h1', wert: { cp: 10 }, pv: ['g1h1', 'e5g4', 'e2e3', 'h7h5', 'd1e2', 'c5e7', 'b1c3', 'f6g6'] },
  ],
};
function nachE3(): { fen: string; analyse: EngineAnalyse } {
  const c = new Chess(LEIF);
  c.move('e3');
  return { fen: c.fen(), analyse: { fen: c.fen(), tiefe: 18, zeilen: [{ zug: 'e5c4', wert: { cp: 107 }, pv: ['e5c4', 'd2d4', 'c5e7', 'b2b3', 'c4d6', 'c2c4', 'f6g6', 'e1d3'] }] } };
}

describe('E286 – Erklärungen', () => {
  it('Leifs Fall: nennt das Schach, alle Abwehrzüge (auch d4) und den Materialgewinn der Variante', () => {
    const u = zugBeurteilen(LEIF, 'e2e3', vorher, nachE3().analyse)!;
    expect(u.einstufung).toBe('patzer');
    expect(u.motiv).toBe('gabel_verpasst');
    expect(u.text).toContain('Du standst im Schach (Läufer c5) – d4, e3, Tf2 und Kh1 wehren es ab.');
    expect(u.text).toContain('d4 hätte Läufer c5 und Springer e5 zugleich angegriffen – das gewinnt Material (6. d4 Sc4 7. dxc5 Sxb2)');
    expect(u.text).toContain('Besser war d4.');
    expect(satzPruefen(u.text, [LEIF])).toBe(true);
  });

  it('eine Gabel ohne Materialgewinn in der Variante wird nicht als Gabel verkauft', () => {
    const flach: EngineAnalyse = { ...vorher, zeilen: [{ ...vorher.zeilen[0]!, pv: ['d2d4', 'c5b6'] }, ...vorher.zeilen.slice(1)] };
    const u = zugBeurteilen(LEIF, 'e2e3', flach, nachE3().analyse)!;
    expect(u.motiv).not.toBe('gabel_verpasst');
    expect(u.text).not.toContain('zugleich angegriffen');
    expect(u.text).toContain('Du standst im Schach');
  });

  it('materialNachPv zählt erst nach dem Zurückschlagen (gerade Zahl Halbzüge)', () => {
    // 1. e4 d5: exd5 Dxd5 – Bauer gegen Bauer
    const c = new Chess();
    c.move('e4');
    c.move('d5');
    expect(materialNachPv(c.fen(), ['e4d5'], 'w')).toBe(0); // ohne Antwort nicht gezählt
    expect(materialNachPv(c.fen(), ['e4d5', 'd8d5'], 'w')).toBe(0);
    // Springer hängt: Schwarz schlägt ihn, nichts zurück
    const h = '4k3/8/8/3n4/8/8/8/3QK3 w - - 0 1';
    expect(materialNachPv(h, ['d1d5', 'e8e7'], 'w')).toBe(3);
    expect(materialNachPv(h, ['d1d5', 'e8e7'], 'b')).toBe(-3);
  });

  it('satzPruefen lehnt Figuren ab, die nicht auf dem genannten Feld stehen', () => {
    expect(satzPruefen('d4 greift Läufer c5 und Springer e5 an.', [LEIF])).toBe(true);
    expect(satzPruefen('d4 greift Dame c5 an.', [LEIF])).toBe(false);
    expect(satzPruefen('Turm h8 und König e8.', [LEIF])).toBe(true);
    expect(satzPruefen('Turm h1 steht schlecht.', [LEIF])).toBe(false);
  });

  it('kein Schach → kein Hinweis; im Schach alle Abwehrzüge aus chess.js', () => {
    const c = new Chess();
    const m = c.move('e4');
    expect(schachHinweis(new Chess().fen(), m, null)).toBe('');
    // König e1 im Schach durch den Turm a1 – nur Königszüge helfen
    const fen = '4k3/8/8/8/8/8/8/r3K2R w K - 0 1';
    const s = new Chess(fen);
    const gespielt = s.move('Kd2');
    expect(schachHinweis(fen, gespielt, { uci: 'e1e2', san: 'Ke2', pvSan: ['Ke2'] })).toBe('Du standst im Schach (Turm a1) – Kd2, Ke2 und Kf2 wehren es ab. ');
  });

  it('Maia-Anteil: nur legale Züge, gerundet; ohne Policy 503', async () => {
    const d = await testDorf({
      schachMaia: async () => 'e2e4',
      schachMaiaPolicy: async () => [
        { zug: 'e2e3', p: 61.7 },
        { zug: 'd2d4', p: 20.2 },
        { zug: 'a7a5', p: 9 }, // illegal für Weiß – fällt weg
      ],
    });
    await passwortSetzen(d.db, d.uhr, 'e286-Passwort-sehr-lang');
    const r = await d.app.inject({ method: 'POST', url: '/api/anmeldung', headers: { origin: ORIGIN }, payload: { passwort: 'e286-Passwort-sehr-lang' } });
    const h = { origin: ORIGIN, cookie: cookieAus(r.headers['set-cookie']) };
    const post = (payload: object) => d.app.inject({ method: 'POST', url: '/api/schach/maia/anteil', headers: h, payload });
    expect((await post({ fen: LEIF, elo: 1100, zug: 'e2e3' })).json()).toEqual({ anteil: 62, haeufigster: { zug: 'e2e3', p: 62 } });
    expect((await post({ fen: LEIF, elo: 1100, zug: 'g1h1' })).json()).toEqual({ anteil: null, haeufigster: { zug: 'e2e3', p: 62 } });
    expect((await post({ fen: LEIF, elo: 1050, zug: 'e2e3' })).statusCode).toBe(400);
    expect((await post({ fen: LEIF, elo: 1100, zug: 'kaputt' })).statusCode).toBe(400);

    const ohne = await testDorf({ schachMaia: async () => 'e2e4' });
    await passwortSetzen(ohne.db, ohne.uhr, 'e286-Passwort-sehr-lang');
    const r2 = await ohne.app.inject({ method: 'POST', url: '/api/anmeldung', headers: { origin: ORIGIN }, payload: { passwort: 'e286-Passwort-sehr-lang' } });
    const h2 = { origin: ORIGIN, cookie: cookieAus(r2.headers['set-cookie']) };
    expect((await ohne.app.inject({ method: 'POST', url: '/api/schach/maia/anteil', headers: h2, payload: { fen: LEIF, elo: 1100, zug: 'e2e3' } })).statusCode).toBe(503);
  });
});
