import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { KRYPTO_STANDARD, type KryptoEinstellung } from '@dorf/shared';
import { TestUhr } from '../src/uhr.js';
import { Kryptowerk, kryptoDb, type LlmAnfrage, type LlmAntwort } from '../src/krypto/motor.js';
import type { DexScreener, RugCheck } from '../src/krypto/quellen.js';
import { DexApi, DexMarkt, DexWiedergabe, staendeAusPaaren, type DexStand } from '../src/krypto/dex.js';
import { dexFilter, dexSortieren, poolGebuehr, pumpswapGebuehrProzent, type DexKandidat } from '../src/krypto/dexstrategie.js';
import { Backtests } from '../src/krypto/backtest.js';
import { kryptoServer } from '../src/krypto/server.js';
const G = 'g'.repeat(40);
import { einstellungPruefen } from '../src/krypto/einstellung.js';

/** E276: Markt „dex“ (DexScreener/GeckoTerminal, Solana-Pools) – alles ohne Netz, Zeit über TestUhr. */

const T0 = Date.UTC(2026, 11, 1, 8, 0, 0);
const SOL = 200;
const M = (i: number) => `Mint${String(i).padStart(36, '0')}`;

/** Starter-Einstellung der Grok Arena: trending, split, TP +8 %, SL −20 %, Trail 15 %, Liquidität 20k–150k $, flat 0,5 % */
function starter(o: Partial<KryptoEinstellung> = {}): KryptoEinstellung {
  const e = structuredClone(KRYPTO_STANDARD);
  return {
    ...e,
    name: 'trending-list-follower',
    markt: 'dex',
    filter: { ...e.filter, minAlterSek: 0, maxAlterSek: 30 * 86_400, minLiquiditaetUsd: 20_000, maxLiquiditaetUsd: 150_000 },
    regeln: { ...e.regeln, sortierung: 'trending', topN: 3 },
    limits: { ...e.limits, budgetUsd: 1000, einsatzProTradeUsd: 100, positionProzent: 100, maxOffen: 3 },
    ausstieg: { ...e.ausstieg, takeProfit: [{ beiProzent: 8, verkaufProzent: 50 }], stopLossProzent: 20, stil: 'split', runnerTrailProzent: 15, maxHaltMinuten: 0 },
    simulation: { ...e.simulation, gebuehrModell: 'flat', gebuehrProSeiteProzent: 0.5 },
    ...o,
  };
}

function stand(mint: string, zeit: number, o: Partial<DexStand> = {}): DexStand {
  return {
    mint, zeit, symbol: mint.slice(-4), name: mint, dex: 'raydium', labels: [], pool: `P${mint}`, preisUsd: 1, solUsd: SOL, liqUsd: 50_000, mcap: 500_000, fdv: 500_000,
    volM5: 5000, volH1: 40_000, chgM5: 1, chgH1: 2, kaeufeM5: 20, verkaeufeM5: 10, txH1: 300, erstellt: zeit - 3 * 3600_000, tags: [], ...o,
  };
}

function aufbau(o: { llm?: (a: LlmAnfrage) => Promise<LlmAntwort>; buzz?: (m: string) => number | null } = {}) {
  const uhr = new TestUhr(T0);
  const db = kryptoDb(':memory:');
  const sicht = new DexWiedergabe();
  sicht.solSetzen(SOL);
  const leer = { async paare() { return { schnappschuesse: [], solUsd: null }; } } as unknown as DexScreener;
  const rug = { bereit: () => false, async bericht() { throw new Error('nie'); } } as unknown as RugCheck;
  const werk = new Kryptowerk({
    db, uhr, dex: leer, rug, zufall: () => 0.99, dexSicht: sicht, dexOhneLlm: !o.llm,
    ...(o.llm ? { llm: o.llm } : {}),
    ...(o.buzz ? { xbuzz: { posts: async (m: string) => o.buzz!(m) } } : {}),
  });
  // Kurs 1 ms nach „jetzt“ (neuer als ein Einstieg in diesem Moment – wie die nächste Abfrage)
  const kurs = (mint: string, x: Partial<DexStand> = {}) => sicht.einspielen(stand(mint, uhr.jetzt() + 1, x));
  const schritt = async (ms = 60_000) => {
    uhr.vor(ms);
    await werk.takt();
  };
  const trades = (botId: string) => db.prepare('SELECT art, mint, sol, token, grund FROM trades WHERE bot_id = ? ORDER BY id').all(botId) as { art: string; mint: string; sol: number; token: number; grund: string }[];
  const kasse = (botId: string) => (db.prepare('SELECT kasse_sol FROM bots WHERE id = ?').get(botId) as { kasse_sol: number }).kasse_sol;
  return { uhr, db, sicht, werk, kurs, schritt, trades, kasse };
}

describe('E276: DexScreener-Antworten → Stände', () => {
  it('nimmt je Token das Solana-Paar mit der größten Liquidität (erlaubte DEX, Gegenwert SOL/USDC), SOL-Kurs aus dem SOL-Paar', () => {
    const paar = (dexId: string, liq: number, quote: string, o: Record<string, unknown> = {}) => ({
      chainId: 'solana', dexId, pairAddress: `P${dexId}${liq}`, baseToken: { address: M(1), name: 'Eins', symbol: 'EINS' }, quoteToken: { address: quote },
      priceNative: '0.005', priceUsd: '1.0', liquidity: { usd: liq }, volume: { m5: 100, h1: 2000 }, priceChange: { m5: 1.5, h1: -3 }, txns: { m5: { buys: 5, sells: 2 }, h1: { buys: 50, sells: 40 } }, marketCap: 900_000, pairCreatedAt: T0 - 86_400_000, ...o,
    });
    const SOLM = 'So11111111111111111111111111111111111111112';
    const r = staendeAusPaaren([paar('raydium', 30_000, SOLM), paar('meteora', 80_000, 'EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v', { labels: ['DLMM'] }), paar('pumpfun', 999_999, SOLM), { chainId: 'base', dexId: 'uniswap' }, 'Müll'], T0);
    expect(r.solUsd).toBe(200);
    expect(r.staende).toHaveLength(1);
    const s = r.staende[0]!;
    expect(s).toMatchObject({ mint: M(1), dex: 'meteora', labels: ['DLMM'], liqUsd: 80_000, preisUsd: 1, txH1: 90, chgH1: -3, solUsd: 200, erstellt: T0 - 86_400_000 });
  });

  it('DexMarkt: entdeckt (mit Merkmalen), holt Kurse in 30er-Blöcken, zeichnet dex_kurse/dex_tokens auf, vergisst Tokens ohne erlaubtes Paar', async () => {
    const db = kryptoDb(':memory:');
    let jetzt = T0;
    const urls: string[] = [];
    const holen = (async (u: string) => {
      urls.push(u);
      const url = new URL(u);
      const antwort = (x: unknown) => new Response(JSON.stringify(x), { status: 200 });
      if (url.pathname === '/token-boosts/top/v1') return antwort([{ chainId: 'solana', tokenAddress: M(1) }, { chainId: 'ethereum', tokenAddress: M(9) }]);
      if (url.pathname.startsWith('/token-')) return antwort(Array.from({ length: 40 }, (_, i) => ({ chainId: 'solana', tokenAddress: M(100 + i) })));
      if (url.pathname.includes('/search')) return antwort({ pairs: [] });
      if (url.host.includes('gecko')) return antwort({ data: [{ relationships: { base_token: { data: { id: `solana_${M(2)}` } } } }] });
      if (url.pathname.startsWith('/tokens/v1/solana/')) {
        const mints = url.pathname.split('/').pop()!.split(',');
        // nur M(1) und M(2) haben ein erlaubtes Paar
        return antwort(mints.filter((m) => m === M(1) || m === M(2)).map((m) => ({ chainId: 'solana', dexId: 'pumpswap', pairAddress: `P${m}`, baseToken: { address: m, name: m, symbol: 'X' }, quoteToken: { address: 'So11111111111111111111111111111111111111112' }, priceNative: '0.01', priceUsd: '2', liquidity: { usd: 40_000 }, pairCreatedAt: T0 - 3600_000 })));
      }
      return new Response('nein', { status: 404 });
    }) as typeof fetch;
    const markt = new DexMarkt({ db, api: new DexApi({ holen, jetzt: () => jetzt }), jetzt: () => jetzt });
    await markt.schritt(new Set(), true);
    expect(urls.filter((u) => u.includes('/tokens/v1/solana/'))).toHaveLength(2); // 42 Tokens → 2 Anfragen
    expect(markt.solUsd()).toBe(200);
    expect(markt.stand(M(1))?.tags).toContain('boost_top');
    expect(markt.stand(M(2))?.tags).toContain('gt_trending');
    expect(markt.stand(M(9))).toBeNull();
    expect(markt.beobachtet).toBe(2); // ohne erlaubtes Paar vergessen
    expect((db.prepare('SELECT COUNT(*) AS n FROM dex_kurse').get() as { n: number }).n).toBe(2);
    expect(db.prepare('SELECT dex, erstellt FROM dex_tokens WHERE mint = ?').get(M(1))).toEqual({ dex: 'pumpswap', erstellt: T0 - 3600_000 });
    // ohne laufenden dex-Bot und ohne Positionen: kein Abruf
    urls.length = 0;
    jetzt += 120_000;
    await markt.schritt(new Set(), false);
    expect(urls).toHaveLength(0);
    // gehaltene Tokens auch ohne laufenden Bot
    await markt.schritt(new Set([M(1)]), false);
    expect(urls.some((u) => u.includes(M(1)))).toBe(true);
    expect(markt.historie(M(1), jetzt).spanneMin).toBe(2);
  });
});

describe('E276: Filter und Rangfolge (Starter-Kit)', () => {
  const h = { spanneMin: 30, abHochProzent: -10 };
  const e = (f: Partial<KryptoEinstellung['filter']>) => ({ ...starter(), filter: { ...starter().filter, ...f } });
  it('jeder Filter hat seinen Grund – ohne Feld ist er aus', () => {
    expect(dexFilter(starter(), stand(M(1), T0), h, T0)).toBeNull();
    expect(dexFilter(starter(), stand(M(1), T0 - 4 * 60_000), h, T0)).toMatch(/älter als 3 min/);
    expect(dexFilter(starter(), stand(M(1), T0, { kaeufeM5: 0, verkaeufeM5: 0 }), h, T0)).toMatch(/keine Trades/);
    expect(dexFilter(starter(), stand(M(1), T0, { liqUsd: 10_000 }), h, T0)).toMatch(/Liquidität/);
    expect(dexFilter(starter(), stand(M(1), T0, { liqUsd: 150_000 }), h, T0)).toMatch(/Gebühren-Bremse/);
    expect(dexFilter(starter(), stand(M(1), T0, { erstellt: null }), h, T0)).toMatch(/Alter des Pools/);
    expect(dexFilter(e({ minAlterSek: 4 * 3600 }), stand(M(1), T0), h, T0)).toMatch(/jünger/);
    expect(dexFilter(e({ maxAlterSek: 3600 }), stand(M(1), T0), h, T0)).toMatch(/älter als 1 h/);
    expect(dexFilter(e({ minTxH1: 500 }), stand(M(1), T0), h, T0)).toMatch(/Trades in 1 h/);
    expect(dexFilter(e({ maxAenderungH1: 50 }), stand(M(1), T0, { chgH1: 80 }), h, T0)).toMatch(/hinterherlaufen: 1 h/);
    expect(dexFilter(e({ maxAenderungM5: 10 }), stand(M(1), T0, { chgM5: 12 }), h, T0)).toMatch(/hinterherlaufen: 5 min/);
    expect(dexFilter(e({ minAbsAenderungH1: 5 }), stand(M(1), T0, { chgH1: 2 }), h, T0)).toMatch(/flaches Momentum/);
    expect(dexFilter(e({ minAbsAenderungH1: 5 }), stand(M(1), T0, { chgH1: -6 }), h, T0)).toBeNull();
    expect(dexFilter(e({ maxAenderungH1: 50 }), stand(M(1), T0, { chgH1: null }), h, T0)).toMatch(/unbekannt/);
    const rug = e({ maxLiqZuMcap: { grenze: 0.5, unterStunden: 24 } });
    expect(dexFilter(rug, stand(M(1), T0, { liqUsd: 60_000, mcap: 100_000 }), h, T0)).toMatch(/Rug-Filter/);
    expect(dexFilter(rug, stand(M(1), T0, { mcap: null }), h, T0)).toMatch(/Marktwert unbekannt/);
    expect(dexFilter(rug, stand(M(1), T0, { liqUsd: 60_000, mcap: 100_000, erstellt: T0 - 48 * 3600_000 }), h, T0)).toBeNull();
    expect(dexFilter(e({ minHistorieMinuten: 45 }), stand(M(1), T0), h, T0)).toMatch(/Historie/);
    const rs = e({ ruecksetzer60m: { minProzent: 8, maxProzent: 30 } });
    expect(dexFilter(rs, stand(M(1), T0), { spanneMin: 30, abHochProzent: -3 }, T0)).toMatch(/zu nah am Hoch/);
    expect(dexFilter(rs, stand(M(1), T0), { spanneMin: 30, abHochProzent: -40 }, T0)).toMatch(/fallendes Messer/);
    expect(dexFilter(rs, stand(M(1), T0), { spanneMin: 30, abHochProzent: -12 }, T0)).toBeNull();
  });

  it('Rangfolgen trending, buzz, volumenSpike, juengste, buzzDip', () => {
    const k = (i: number, o: Partial<DexStand>, buzz: number | null = null, ab: number | null = null): DexKandidat => ({ s: stand(M(i), T0, o), h: { spanneMin: 60, abHochProzent: ab }, buzz });
    const liste = [k(1, { volH1: 90_000 }), k(2, { volH1: 10_000, tags: ['boost_top'] }), k(3, { volH1: 50_000, chgH1: -10 })];
    const reihe = (sort: NonNullable<KryptoEinstellung['regeln']['sortierung']>, l: DexKandidat[]) => dexSortieren({ ...starter(), regeln: { ...starter().regeln, sortierung: sort } }, l, T0).map((x) => x.s.mint);
    expect(reihe('trending', liste)).toEqual([M(2), M(3), M(1)]);
    expect(reihe('volumenSpike', [k(1, { volM5: 1000, volH1: 60_000 }), k(2, { volM5: 4000, volH1: 20_000 })])).toEqual([M(2), M(1)]);
    expect(reihe('juengste', [k(1, { erstellt: T0 - 7200_000 }), k(2, { erstellt: T0 - 600_000 })])).toEqual([M(2), M(1)]);
    expect(reihe('buzz', [k(1, {}, 3), k(2, {}, 12), k(3, { volH1: 1e6 }, 0)])).toEqual([M(2), M(1), M(3)]);
    expect(reihe('buzzDip', [k(1, {}, 50, -2), k(2, {}, 6, -15), k(3, {}, 2, -15)])).toEqual([M(2), M(3), M(1)]);
  });

  it('Gebühren: PumpSwap-Staffel und Raydium AMM v4 belegt, sonst gekennzeichnete Annahme', () => {
    expect(pumpswapGebuehrProzent(100)).toBe(1.25);
    expect(pumpswapGebuehrProzent(5000)).toBe(1.0);
    expect(pumpswapGebuehrProzent(200_000)).toBe(0.3);
    expect(poolGebuehr({ dex: 'pumpswap', labels: [], mcap: 1_000_000, fdv: null, solUsd: 200 })).toEqual({ prozent: 1.0, belegt: true });
    expect(poolGebuehr({ dex: 'raydium', labels: [], mcap: null, fdv: null, solUsd: 200 })).toEqual({ prozent: 0.25, belegt: true });
    expect(poolGebuehr({ dex: 'raydium', labels: ['CLMM'], mcap: null, fdv: null, solUsd: 200 })).toEqual({ prozent: 1, belegt: false });
    expect(poolGebuehr({ dex: 'orca', labels: [], mcap: null, fdv: null, solUsd: 200 }).belegt).toBe(false);
  });

  it('Einstellung: markt dex nur mit regeln/turnier, turnier nur im dex mit Persönlichkeit, Liquidität min < max, maxHaltMinuten 0 erlaubt', () => {
    expect(einstellungPruefen(starter()).ausstieg.maxHaltMinuten).toBe(0);
    expect(() => einstellungPruefen(starter({ art: 'bandit' }))).toThrow();
    expect(() => einstellungPruefen({ ...structuredClone(KRYPTO_STANDARD), art: 'turnier', prompt: 'Ich bin ein mutiger Bot.' })).toThrow();
    expect(() => einstellungPruefen(starter({ art: 'turnier', prompt: 'kurz' }))).toThrow();
    expect(einstellungPruefen(starter({ art: 'turnier', prompt: 'Ich bin ein mutiger Trend-Reiter.' })).art).toBe('turnier');
    expect(() => einstellungPruefen({ ...starter(), filter: { ...starter().filter, minLiquiditaetUsd: 200_000 } })).toThrow();
  });
});

describe('E276: Paper im Markt dex', () => {
  it('budgetUsd/einsatzProTradeUsd werden in SOL umgerechnet; kauft Platz 1 nach trending; Pump-Motor fasst dex-Positionen nicht an', async () => {
    const x = aufbau();
    const bot = x.werk.anlegen(starter());
    expect(bot.einstellung.startkapitalSol).toBe(5); // 1000 $ / 200 $
    x.kurs(M(1), { volH1: 90_000 });
    x.kurs(M(2), { tags: ['boost_top'] });
    x.kurs(M(3), { liqUsd: 5000 });
    await x.schritt(1000);
    const t = x.trades(bot.id);
    expect(t).toHaveLength(1);
    expect(t[0]).toMatchObject({ art: 'kauf', mint: M(2) });
    expect(t[0]!.sol).toBeCloseTo(0.5, 6); // 100 $ / 200 $
    // flat 0,5 %: 99,5 $ / 1 $ = 99,5 Token
    expect(t[0]!.token).toBeCloseTo(99.5, 6);
    expect(x.kasse(bot.id)).toBeCloseTo(4.5, 6);
    // die Position gehört dem Markt dex
    expect(x.db.prepare('SELECT markt FROM positionen').get()).toEqual({ markt: 'dex' });
    expect(x.werk.bot(bot.id).kennzahlen.offen).toBe(1);
  });

  it('split: TP +8 % verkauft 50 %, Rest-Stopp auf Einstand, danach Trailing 15 % vom Hoch', async () => {
    const x = aufbau();
    const bot = x.werk.anlegen(starter({ limits: { ...starter().limits, maxOffen: 1 } }));
    x.kurs(M(1));
    await x.schritt(1000);
    x.kurs(M(1), { preisUsd: 1.1 });
    await x.schritt();
    let t = x.trades(bot.id);
    expect(t[1]).toMatchObject({ art: 'verkauf' });
    expect(t[1]!.token).toBeCloseTo(99.5 / 2, 6);
    expect(t[1]!.grund).toMatch(/Take-Profit \+10 % \(50 %, Rest läuft\)/);
    // Stopp auf Einstand: 50 $ Rest-Einstand / 49,75 Token / 0,995 ≈ 1,00999 $
    const pr = JSON.parse((x.db.prepare('SELECT dex_json FROM positionen').get() as { dex_json: string }).dex_json);
    expect(pr.stoppUsd).toBeCloseTo(50 / 49.75 / 0.995, 6);
    expect(pr.runner).toBe(true);
    // weiter hoch, dann 15 % vom Hoch zurück → Trailing
    x.kurs(M(1), { preisUsd: 2 });
    await x.schritt();
    expect(x.trades(bot.id)).toHaveLength(2);
    x.kurs(M(1), { preisUsd: 1.69 });
    await x.schritt();
    t = x.trades(bot.id);
    expect(t[2]!.grund).toMatch(/Runner-Trailing/);
    expect(x.db.prepare('SELECT offen FROM positionen').get()).toEqual({ offen: 0 });
  });

  it('runner verkauft 25 %, Stopp auf Einstand greift; full verkauft alles; Stop-Loss −20 %', async () => {
    const x = aufbau();
    const r = x.werk.anlegen(starter({ name: 'runner', ausstieg: { ...starter().ausstieg, stil: 'runner' }, limits: { ...starter().limits, maxOffen: 1 } }));
    x.kurs(M(1));
    await x.schritt(1000);
    x.kurs(M(1), { preisUsd: 1.09 });
    await x.schritt();
    expect(x.trades(r.id)[1]!.token).toBeCloseTo(99.5 * 0.25, 6);
    x.kurs(M(1), { preisUsd: 1.0 });
    await x.schritt();
    expect(x.trades(r.id)[2]!.grund).toMatch(/Stopp auf Einstand/);

    const y = aufbau();
    const f = y.werk.anlegen(starter({ name: 'full', ausstieg: { ...starter().ausstieg, stil: 'full' }, limits: { ...starter().limits, maxOffen: 1 } }));
    y.kurs(M(1));
    y.kurs(M(2), { volH1: 1000 });
    await y.schritt(1000);
    y.kurs(M(1), { preisUsd: 1.08 });
    await y.schritt();
    expect(y.trades(f.id)[1]!.token).toBeCloseTo(99.5, 6);
    expect(y.trades(f.id)[1]!.grund).toMatch(/alles/);
    // neue Position, Stop-Loss
    y.uhr.vor(60_000);
    y.kurs(M(2), { volH1: 1000 });
    await y.werk.takt();
    const kauf = y.trades(f.id).filter((t) => t.art === 'kauf');
    expect(kauf.length).toBe(2);
    y.kurs(kauf[1]!.mint, { preisUsd: 0.79 });
    await y.schritt();
    expect(y.trades(f.id).some((t) => t.art === 'verkauf' && t.mint === kauf[1]!.mint && /Stop-Loss -2/.test(t.grund))).toBe(true);
  });

  it('Liquiditäts-Notaus; maxHaltMinuten 0 hält beliebig lange, > 0 verkauft nach der Zeit', async () => {
    const x = aufbau();
    const a = x.werk.anlegen(starter({ name: 'notaus', ausstieg: { ...starter().ausstieg, liquiditaetNotausUsd: 15_000 }, limits: { ...starter().limits, maxOffen: 1 } }));
    x.kurs(M(1));
    await x.schritt(1000);
    for (let i = 0; i < 300; i++) {
      x.kurs(M(1), { preisUsd: 1.01 });
      await x.schritt();
    }
    expect(x.trades(a.id)).toHaveLength(1); // 5 h, kein Zeit-Stopp
    x.kurs(M(1), { liqUsd: 9000 });
    await x.schritt();
    expect(x.trades(a.id)[1]!.grund).toMatch(/Notausstieg/);

    const y = aufbau();
    const b = y.werk.anlegen(starter({ ausstieg: { ...starter().ausstieg, maxHaltMinuten: 30 }, limits: { ...starter().limits, maxOffen: 1 } }));
    y.kurs(M(1));
    await y.schritt(1000);
    for (let i = 0; i < 31; i++) {
      y.kurs(M(1), { preisUsd: 1.01 });
      await y.schritt();
    }
    expect(y.trades(b.id)[1]!.grund).toMatch(/Haltedauer 30 min/);
  });

  it('topN und taktMinuten: nur alle N Minuten ein Einstieg; realistisch rechnet Pool-Gebühr + Preiseinfluss, flat nicht', async () => {
    const x = aufbau();
    const bot = x.werk.anlegen(starter({ regeln: { ...starter().regeln, taktMinuten: 15, topN: 1 } }));
    x.kurs(M(1));
    await x.schritt(1000);
    expect(x.trades(bot.id)).toHaveLength(1);
    for (let i = 0; i < 14; i++) {
      x.kurs(M(1));
      x.kurs(M(2));
      await x.schritt();
    }
    expect(x.trades(bot.id)).toHaveLength(1);
    x.kurs(M(2));
    await x.schritt();
    expect(x.trades(bot.id)).toHaveLength(2);

    const y = aufbau();
    const r = y.werk.anlegen(starter({ name: 'real', simulation: { ...starter().simulation, gebuehrModell: 'realistisch', verzoegerungMs: 1000, fehlschlagProzent: 0 } }));
    y.kurs(M(1), { dex: 'orca' });
    await y.schritt(1000);
    expect(y.trades(r.id)).toHaveLength(0); // wartet auf den Kurs nach der Verzögerung
    y.uhr.vor(1500);
    y.kurs(M(1), { dex: 'orca' });
    await y.schritt(100);
    const k = y.trades(r.id)[0]!;
    // Annahme 1 % und Preiseinfluss bei 50 000 $ Liquidität → deutlich weniger als 99,5 Token
    expect(k.token).toBeLessThan(99);
    expect(k.grund).toMatch(/Pool-Gebühr angenommen 1\.00 %/);
  });

  it('maxTagesverlustUsd sperrt weitere Käufe; ohne SOL-Kurs lässt sich budgetUsd nicht umrechnen', async () => {
    const x = aufbau();
    const bot = x.werk.anlegen(starter({ limits: { ...starter().limits, maxTagesverlustUsd: 20, maxOffen: 1 } }));
    x.kurs(M(1));
    await x.schritt(1000);
    x.kurs(M(1), { preisUsd: 0.7 });
    await x.schritt(); // Stop-Loss, ~ −30 $
    x.kurs(M(2));
    await x.schritt();
    expect(x.trades(bot.id).filter((t) => t.art === 'kauf')).toHaveLength(1);

    const uhr = new TestUhr(T0);
    const werk = new Kryptowerk({ db: kryptoDb(':memory:'), uhr, dex: {} as DexScreener, rug: {} as RugCheck, dexSicht: new DexWiedergabe() });
    expect(() => werk.anlegen(starter())).toThrow(/SOL-Kurs/);
  });

  it('X-Buzz: ohne Antwort (kein Schlüssel) bleibt der Bot in Cash; mit genug Posts kauft er den mit dem meisten Buzz', async () => {
    const posts = new Map<string, number | null>();
    const x = aufbau({ buzz: (m) => posts.get(m) ?? null });
    const bot = x.werk.anlegen(starter({ regeln: { ...starter().regeln, sortierung: 'buzz', signale: { ...starter().regeln.signale!, xBuzz: { an: true, minPosts: 3, minuten: 15 } } } }));
    x.kurs(M(1));
    x.kurs(M(2));
    await x.schritt(1000);
    expect(x.trades(bot.id)).toHaveLength(0);
    expect((x.db.prepare("SELECT grund FROM entscheidungen WHERE aktion = 'hold'").get() as { grund: string }).grund).toMatch(/bleibt in Cash/);
    posts.set(M(1), 4).set(M(2), 9);
    x.kurs(M(1));
    x.kurs(M(2));
    await x.schritt();
    expect(x.trades(bot.id)[0]).toMatchObject({ art: 'kauf', mint: M(2) });
  });
});

describe('E278: Turnier-Bot (Brief → LLM)', () => {
  const turnier = () => starter({ art: 'turnier', name: 'Grok-Kopie', prompt: 'Du bist ein frecher Trend-Reiter, der Boosts liebt.', minSicherheit: 0.5 });
  it('kauft nur Mints aus dem Brief; Fehler des LLM → Regel-Rückfall', async () => {
    const anfragen: LlmAnfrage[] = [];
    let antwort: LlmAntwort | Error = { action: 'buy', token: 'NichtImBrief1111111111111111111111111', confidence: 0.9, reason: 'shiny' };
    const x = aufbau({
      llm: async (a) => {
        anfragen.push(a);
        if (antwort instanceof Error) throw antwort;
        return antwort;
      },
    });
    const bot = x.werk.anlegen(turnier());
    x.kurs(M(1));
    x.kurs(M(2), { tags: ['boost_top'] });
    await x.schritt(1000);
    await new Promise((r) => setImmediate(r));
    expect(anfragen[0]!.art).toBe('turnier');
    const brief = (anfragen[0]!.daten as { brief: { mint: string }[] }).brief;
    expect(brief.map((b) => b.mint)).toEqual([M(2), M(1)]);
    expect(x.trades(bot.id)).toHaveLength(0);
    expect((x.db.prepare("SELECT grund FROM entscheidungen WHERE aktion = 'hold'").get() as { grund: string }).grund).toMatch(/nicht im Brief/);
    // LLM wählt Platz 2
    antwort = { action: 'buy', token: M(1), confidence: 0.8, reason: 'Ooh, shiny gossip!' };
    x.kurs(M(1));
    x.kurs(M(2), { tags: ['boost_top'] });
    await x.schritt();
    await new Promise((r) => setImmediate(r));
    expect(x.trades(bot.id)[0]).toMatchObject({ mint: M(1) });
    expect(x.trades(bot.id)[0]!.grund).toMatch(/LLM: Ooh/);
    // Fehler → Regel kauft Platz 1
    antwort = new Error('Tagesdeckel Turnier erreicht');
    x.kurs(M(1));
    x.kurs(M(2), { tags: ['boost_top'] });
    await x.schritt();
    await new Promise((r) => setImmediate(r));
    expect(x.trades(bot.id).at(-1)).toMatchObject({ art: 'kauf', mint: M(2) });
    expect(x.trades(bot.id).at(-1)!.grund).toMatch(/Tagesdeckel Turnier erreicht – Regel/);
  });

  it('Gruppe turnier: höchstens 50, nie scharf, nur markt dex', async () => {
    const x = aufbau();
    for (let i = 0; i < 50; i++) x.werk.anlegen(turnier(), 'paper', { gruppe: 'turnier', starten: false });
    expect(() => x.werk.anlegen(turnier(), 'paper', { gruppe: 'turnier' })).toThrow(/50/);
    expect(() => x.werk.anlegen(structuredClone(KRYPTO_STANDARD), 'paper', { gruppe: 'turnier' })).toThrow();
    expect(() => x.werk.anlegen(turnier(), 'paper', { gruppe: 'gibtsnicht' })).toThrow();
    const id = x.werk.uebersicht().bots[0]!.id;
    expect(x.werk.uebersicht().bots[0]!.gruppe).toBe('turnier');
    expect(x.werk.uebersicht().bots[0]!.status).toBe('pausiert');
    await expect(x.werk.scharfSchalten(id, { budgetSol: 1, maxTradeSol: 0.1, maxTagesverlustSol: 1 } as never)).rejects.toThrow(/nur im Paper/);
  });
});

describe('E276: Backtest im Markt dex', () => {
  function aufzeichnung(minuten: number, tokens: number, pfad = ':memory:') {
    const db = kryptoDb(pfad);
    const tok = db.prepare('INSERT INTO dex_tokens (mint, symbol, name, pool, dex, labels, erstellt, zuerst, zuletzt) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)');
    const kurs = db.prepare('INSERT INTO dex_kurse (mint, zeit, preis_usd, sol_usd, liq_usd, mcap, fdv, vol_m5, vol_h1, chg_m5, chg_h1, kaeufe_m5, verkaeufe_m5, tx_h1, tags) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)');
    db.transaction(() => {
      for (let i = 0; i < tokens; i++) {
        tok.run(M(i), `T${i}`, `T${i}`, `P${i}`, i % 2 ? 'pumpswap' : 'raydium', '', T0 - 86_400_000, T0, T0 + minuten * 60_000);
        for (let t = 0; t < minuten; t++) {
          const p = 1 + 0.15 * Math.sin(i + t / 7);
          kurs.run(M(i), T0 + t * 60_000 + (i % 50) * 100, p, SOL, 20_000 + (i % 10) * 15_000, 400_000, 400_000, 3000, 30_000 + i, 0.5, Math.sin(i) * 10, 20, 10, 300, i % 5 ? '' : 'boost_top');
        }
      }
    })();
    return db;
  }

  it('Starter-Einstellung läuft über die Aufzeichnung (gleiche Maschine wie Paper) und meldet die Grenzen', async () => {
    const db = aufzeichnung(6 * 60, 60);
    const bt = new Backtests({ db, jetzt: () => T0 });
    expect(bt.bereich('dex').von).toBe(T0);
    const j = await bt.fertig(bt.starten(starter()).id);
    expect(j.status, j.fehler).toBe('fertig');
    expect(j.daten!.tokens).toBe(60);
    expect(j.ergebnis!.kennzahlen.trades).toBeGreaterThan(5);
    expect(j.ergebnis!.hinweise!.join(' ')).toMatch(/Minuten-Stände/);
    // Turnier-Bots gehen auch – mit Regel statt LLM
    const t = await bt.fertig(bt.starten(starter({ art: 'turnier', prompt: 'Du bist ein frecher Trend-Reiter.' })).id);
    expect(t.status, t.fehler).toBe('fertig');
    expect(t.ergebnis!.hinweise!.join(' ')).toMatch(/Regel-Rangfolge/);
    expect(t.ergebnis!.kennzahlen.trades).toBe(j.ergebnis!.kennzahlen.trades);
  }, 60_000);

  it('Abnahme: Starter-Backtest über 72 h im Worker – Hauptprozess bleibt frei', async () => {
    const pfad = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'dex-bt-')), 'krypto.db');
    const db = aufzeichnung(72 * 60, 150, pfad);
    const bt = new Backtests({ db, jetzt: () => T0, worker: { datei: new URL('../src/krypto/backtest-worker.ts', import.meta.url), execArgv: ['--import', 'tsx'], dbPfad: pfad } });
    const job = bt.starten(starter());
    let luecke = 0;
    let zuletzt = performance.now();
    const t = setInterval(() => {
      luecke = Math.max(luecke, performance.now() - zuletzt);
      zuletzt = performance.now();
    }, 10);
    let j;
    while ((j = bt.hole(job.id)).status === 'laeuft') await new Promise((r) => setTimeout(r, 25));
    clearInterval(t);
    expect(j.status, j.fehler).toBe('fertig');
    expect(j.daten!.kurse).toBe(72 * 60 * 150);
    expect(j.ergebnis!.kennzahlen.trades).toBeGreaterThan(10);
    expect(luecke).toBeLessThan(250);
    db.close();
  }, 180_000);

  it('Server: „letzte N Stunden“ zählen vom Ende der dex-Aufzeichnung, GET meldet beide Bereiche', async () => {
    const db = aufzeichnung(4 * 60, 5);
    // Pump.fun-Aufzeichnung endet viel früher – darf den dex-Zeitraum nicht verschieben
    db.prepare("INSERT INTO kurse (mint, zeit, preis_sol, dex) VALUES ('PUMP', ?, 1, 'pump')").run(T0 - 10 * 86_400_000);
    const bt = new Backtests({ db, jetzt: () => T0 });
    const werk = new Kryptowerk({ db, uhr: new TestUhr(), dex: {} as DexScreener, rug: { bereit: () => true } as unknown as RugCheck });
    const app = kryptoServer(werk, G, bt);
    const auth = { authorization: `Bearer ${G}` };
    const l = (await app.inject({ method: 'GET', url: '/backtests', headers: auth })).json();
    expect(l.bereichDex.von).toBe(new Date(T0).toISOString());
    expect(Date.parse(l.bereich.bis)).toBe(T0 - 10 * 86_400_000);
    const r = await app.inject({ method: 'POST', url: '/backtests', headers: auth, payload: { einstellung: starter(), vonStunden: 1 } });
    expect(r.statusCode, r.body).toBe(200);
    const j = r.json();
    expect(Date.parse(j.bis) - Date.parse(j.von)).toBe(3_600_000);
    await bt.fertig(j.id);
  }, 60_000);

  it('ohne dex-Aufzeichnung: klare Meldung', () => {
    const bt = new Backtests({ db: kryptoDb(':memory:'), jetzt: () => T0 });
    expect(() => bt.starten(starter())).toThrow(/dex-Aufzeichnungen/);
  });
});
