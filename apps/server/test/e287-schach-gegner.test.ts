import { describe, expect, it } from 'vitest';
import { Chess } from 'chess.js';
import { GEGNER_MS, UciEngine } from '@dorf/shared/schach';

/** E287 – Der Stockfish-Gegner begrenzt sich ab 1320 selbst (UCI_Elo, geeicht); nur für seinen Zug, danach rechnet die Engine voll. */

function attrappe(bestmove: string) {
  const gesendet: string[] = [];
  let hoerer: (z: string) => void = () => {};
  const e = new UciEngine({
    senden: (z) => {
      gesendet.push(z);
      const antwort = (t: string) => queueMicrotask(() => hoerer(t));
      if (z === 'uci') antwort('uciok');
      else if (z === 'isready') antwort('readyok');
      else if (z.startsWith('go')) {
        // die beste Zeile ist e2e4 – die begrenzte Engine zieht trotzdem ihren bestmove
        antwort('info depth 9 multipv 1 score cp 30 pv e2e4 e7e5');
        antwort(`bestmove ${bestmove}`);
      }
    },
    hoeren: (f) => (hoerer = f),
  });
  return { e, gesendet };
}

describe('E287: Gegner mit geeichter Stärke', () => {
  it('setzt UCI_LimitStrength/UCI_Elo, rechnet auf Zeit und nimmt den bestmove der Engine', async () => {
    const { e, gesendet } = attrappe('d2d4');
    const a = await e.analysieren({ fen: new Chess().fen(), staerke: 1800 });
    expect(a.zeilen.map((z) => z.zug)).toEqual(['d2d4']);
    expect(gesendet).toContain('setoption name MultiPV value 1');
    expect(gesendet).toContain('setoption name UCI_LimitStrength value true');
    expect(gesendet).toContain('setoption name UCI_Elo value 1800');
    expect(gesendet).toContain(`go movetime ${GEGNER_MS}`);
  });

  it('danach (und immer ohne staerke) rechnet die Engine wieder unbegrenzt', async () => {
    const { e, gesendet } = attrappe('e2e4');
    await e.analysieren({ fen: new Chess().fen(), staerke: 2000 });
    gesendet.length = 0;
    const a = await e.analysieren({ fen: new Chess().fen(), tiefe: 8 });
    expect(gesendet).toContain('setoption name UCI_LimitStrength value false');
    expect(gesendet.some((z) => z.startsWith('setoption name UCI_Elo'))).toBe(false);
    expect(gesendet).toContain('go depth 8');
    expect(a.zeilen[0]!.zug).toBe('e2e4');
  });

  it('Stärke wird auf den Bereich von Stockfish begrenzt (1320–3190)', async () => {
    const { e, gesendet } = attrappe('e2e4');
    await e.analysieren({ fen: new Chess().fen(), staerke: 900 });
    await e.analysieren({ fen: new Chess().fen(), staerke: 5000 });
    expect(gesendet).toContain('setoption name UCI_Elo value 1320');
    expect(gesendet).toContain('setoption name UCI_Elo value 3190');
  });
});
