import { describe, expect, it } from 'vitest';
import type { BetaMessage } from '@anthropic-ai/sdk/resources/beta/messages';
import { KRYPTO_GRUPPE_STANDARD, KRYPTO_STANDARD, type KryptoEinstellung } from '@dorf/shared';
import { TestUhr } from '../src/uhr.js';
import { Kryptowerk, kryptoDb, type LlmAnfrage, type LlmAntwort } from '../src/krypto/motor.js';
import type { DexScreener, RugCheck } from '../src/krypto/quellen.js';
import { DexWiedergabe, type DexStand } from '../src/krypto/dex.js';
import { Backtests } from '../src/krypto/backtest.js';
import { kryptoServer } from '../src/krypto/server.js';
import { einstellungPruefen } from '../src/krypto/einstellung.js';
import { pflichtAuswerten, rundeVon } from '../src/krypto/dexwerk.js';
import { rundenText } from '../src/agenten/werkzeuge-hafen.js';
import type { ModellKlient } from '../src/agenten/motor-api.js';
import fs from 'node:fs';
import path from 'node:path';
import { testDorf } from './hilfen.js';

/**
 * E290: Turnier-Regeln wie in „Grok Arena 3“ – Pflicht je Runde mit Last Call, mindestHaltenBisPflicht, trailAbProzent,
 * glockeZurRunde, Crowd-Cap der Gruppe (mit Überlauf), junge Coins, LLM-Budget je Bot/Gruppe, Runden in der Rangliste.
 */

const G = 'g'.repeat(40);
const T0 = Date.UTC(2026, 11, 1, 8, 0, 0); // volle Stunde = Rundenbeginn
const SOL = 200;
const MIN = 60_000;
const M = (i: number) => `Mint${String(i).padStart(36, '0')}`;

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

const PFLICHT = { an: true, rundeMinuten: 60, minUsd: 100, minDollarMinuten: 1000, lastCallAbMin: 25, lastCallBisMin: 45 };
/** Turnier-Bot, der normal NIE kauft (verlangt X-Buzz, den es hier nicht gibt) – nur der Last Call kauft */
const ohneKandidat = (name: string) =>
  starter({ name, art: 'turnier', prompt: 'Ich kaufe nur, was auf X brennt.', regeln: { ...starter().regeln, signale: { ...starter().regeln.signale!, xBuzz: { an: true, minPosts: 50, minuten: 60 } }, pflicht: PFLICHT } });

function stand(mint: string, zeit: number, o: Partial<DexStand> = {}): DexStand {
  return {
    mint, zeit, symbol: mint.slice(-4), name: mint, dex: 'raydium', labels: [], pool: `P${mint}`, preisUsd: 1, solUsd: SOL, liqUsd: 50_000, mcap: 500_000, fdv: 500_000,
    volM5: 5000, volH1: 40_000, chgM5: 1, chgH1: 2, kaeufeM5: 20, verkaeufeM5: 10, txH1: 300, erstellt: zeit - 3 * 3600_000, tags: [], ...o,
  };
}

function aufbau(o: { llm?: (a: LlmAnfrage) => Promise<LlmAntwort> } = {}) {
  const uhr = new TestUhr(T0);
  const db = kryptoDb(':memory:');
  const sicht = new DexWiedergabe();
  sicht.solSetzen(SOL);
  const leer = { async paare() { return { schnappschuesse: [], solUsd: null }; } } as unknown as DexScreener;
  const rug = { bereit: () => false, async bericht() { throw new Error('nie'); } } as unknown as RugCheck;
  const werk = new Kryptowerk({ db, uhr, dex: leer, rug, zufall: () => 0.99, dexSicht: sicht, dexOhneLlm: !o.llm, ...(o.llm ? { llm: o.llm } : {}) });
  const kurs = (mint: string, x: Partial<DexStand> = {}) => sicht.einspielen(stand(mint, uhr.jetzt() + 1, x));
  const schritt = async (ms = MIN) => {
    uhr.vor(ms);
    await werk.takt();
  };
  const trades = (botId: string) => db.prepare('SELECT art, mint, sol, token, grund FROM trades WHERE bot_id = ? ORDER BY id').all(botId) as { art: string; mint: string; sol: number; token: number; grund: string }[];
  const log = (botId: string) => db.prepare('SELECT zeit, aktion, grund FROM entscheidungen WHERE bot_id = ? ORDER BY id').all(botId) as { zeit: number; aktion: string; grund: string }[];
  return { uhr, db, sicht, werk, kurs, schritt, trades, log };
}

describe('E290: Einstellungen (streng geprüft, alte bleiben gültig)', () => {
  it('neue Felder mit Standardwerten, Unbekanntes und Widersprüche abgelehnt, bisherige Einstellungen unverändert gültig', () => {
    const alt = starter({ art: 'turnier', prompt: 'Ich bin ein alter Turnier-Bot.' });
    const a = einstellungPruefen(alt);
    expect(a.regeln.pflicht).toBeUndefined();
    expect(a.ausstieg.glockeZurRunde).toBeUndefined();
    expect(a.filter.jungeCoins).toBeUndefined();
    const n = einstellungPruefen({ ...alt, regeln: { ...alt.regeln, pflicht: { an: true } }, filter: { ...alt.filter, jungeCoins: {} }, limits: { ...alt.limits, llmBudgetUsdTag: 0.5 }, ausstieg: { ...alt.ausstieg, mindestHaltenBisPflicht: true, trailAbProzent: 10, glockeZurRunde: true } });
    expect(n.regeln.pflicht).toEqual(PFLICHT);
    expect(n.filter.jungeCoins).toEqual({ unterMinuten: 120, stil: 'full', maxUsd: 250 });
    expect(n.limits.llmBudgetUsdTag).toBe(0.5);
    expect(() => einstellungPruefen({ ...alt, regeln: { ...alt.regeln, pflicht: { an: true, extra: 1 } } })).toThrow();
    expect(() => einstellungPruefen({ ...alt, regeln: { ...alt.regeln, pflicht: { an: true, lastCallAbMin: 45, lastCallBisMin: 25 } } })).toThrow();
    expect(() => einstellungPruefen({ ...alt, regeln: { ...alt.regeln, pflicht: { an: true, rundeMinuten: 30, lastCallBisMin: 45 } } })).toThrow();
    expect(() => einstellungPruefen({ ...alt, limits: { ...alt.limits, llmBudgetUsdTag: 2 } })).toThrow();
    expect(() => einstellungPruefen({ ...alt, filter: { ...alt.filter, jungeCoins: { stil: 'mond' } } })).toThrow();
  });

  it('Pflicht-Rechnung: Dollar-Minuten mit Teilverkäufen, nur Käufe in der Runde, „auf Kurs“', () => {
    const r = rundeVon(T0 + 25 * MIN, 60);
    expect(r).toEqual({ beginn: T0, ende: T0 + 60 * MIN, minute: 25 });
    const p = { minUsd: 100, minDollarMinuten: 1000 };
    // 100 $ seit Minute 0, nach 4 min halb verkauft: 400 + 50 × 6 = 700 bei Minute 10 → noch nicht, aber auf Kurs
    const pos = [{ geoeffnet: T0, geschlossen: null, kostenUsd: 100, verkaeufe: [{ zeit: T0 + 4 * MIN, anteil: 0.5 }] }];
    expect(pflichtAuswerten(pos, p, T0, T0 + 60 * MIN, T0 + 10 * MIN)).toMatchObject({ erfuellt: false, aufKurs: true, dollarMinuten: 700 });
    expect(pflichtAuswerten(pos, p, T0, T0 + 60 * MIN, T0 + 16 * MIN).erfuellt).toBe(true);
    // geschlossen nach 9 min: nicht erreichbar; 99 $ zählt nie; Kauf der Vorrunde zählt nicht
    expect(pflichtAuswerten([{ geoeffnet: T0, geschlossen: T0 + 9 * MIN, kostenUsd: 100, verkaeufe: [] }], p, T0, T0 + 60 * MIN, T0 + 30 * MIN)).toMatchObject({ erfuellt: false, aufKurs: false });
    expect(pflichtAuswerten([{ geoeffnet: T0, geschlossen: null, kostenUsd: 99, verkaeufe: [] }], p, T0, T0 + 60 * MIN, T0 + 30 * MIN).aufKurs).toBe(false);
    expect(pflichtAuswerten([{ geoeffnet: T0 - MIN, geschlossen: null, kostenUsd: 500, verkaeufe: [] }], p, T0, T0 + 60 * MIN, T0 + 30 * MIN).aufKurs).toBe(false);
    // zu spät gekauft: Minute 55 mit 100 $ schafft nur 500 $·min
    expect(pflichtAuswerten([{ geoeffnet: T0 + 55 * MIN, geschlossen: null, kostenUsd: 100, verkaeufe: [] }], p, T0, T0 + 60 * MIN, T0 + 56 * MIN).aufKurs).toBe(false);
  });
});

describe('E290: Turnier-Regeln für die Gruppe', () => {
  it('bestehende Turnier-Bots bekommen sie EINMAL (nur fehlende Felder), neue Gruppen-Bots beim Anlegen, andere Bots nie', () => {
    const x = aufbau();
    const alt = x.werk.anlegen(starter({ name: 'alt', art: 'turnier', prompt: 'Ich bin ein alter Turnier-Bot.' }), 'paper', { gruppe: 'turnier' });
    const eigen = x.werk.anlegen(starter({ name: 'eigen', ausstieg: { ...starter().ausstieg, glockeZurRunde: false } }), 'paper', { gruppe: 'turnier' });
    const frei = x.werk.anlegen(starter({ name: 'frei' }));
    expect(x.werk.bot(alt.id).einstellung).toMatchObject({ regeln: { pflicht: PFLICHT }, ausstieg: { mindestHaltenBisPflicht: true, trailAbProzent: 10, glockeZurRunde: true }, filter: { jungeCoins: { unterMinuten: 120, stil: 'full', maxUsd: 250 } } });
    expect(x.werk.bot(eigen.id).einstellung.ausstieg.glockeZurRunde).toBe(false);
    expect(x.werk.bot(frei.id).einstellung.regeln.pflicht).toBeUndefined();
    // Bestand von vor E290: Einstellung ohne die Felder, Merker fehlt → beim Start einmal ergänzt, bisherige Felder bleiben
    const vorher = starter({ name: 'grok-7', art: 'turnier', prompt: 'Frech, liebe Boosts.', ausstieg: { ...starter().ausstieg, stopLossProzent: 13 } });
    x.db.prepare('UPDATE bots SET einstellung_json = ? WHERE id = ?').run(JSON.stringify(vorher), alt.id);
    x.db.prepare("DELETE FROM stand WHERE schluessel = 'e290_turnier_regeln'").run();
    const neu = new Kryptowerk({ db: x.db, uhr: x.uhr, dex: {} as DexScreener, rug: { bereit: () => false } as unknown as RugCheck, dexSicht: x.sicht });
    const e = neu.bot(alt.id).einstellung;
    expect(e).toMatchObject({ name: 'grok-7', prompt: 'Frech, liebe Boosts.', ausstieg: { stopLossProzent: 13, glockeZurRunde: true }, regeln: { pflicht: PFLICHT } });
    // nur einmal: danach abgeschaltete Regeln bleiben aus
    neu.aendern(alt.id, { ...e, regeln: { ...e.regeln, pflicht: { ...PFLICHT, an: false } } });
    const wieder = new Kryptowerk({ db: x.db, uhr: x.uhr, dex: {} as DexScreener, rug: { bereit: () => false } as unknown as RugCheck, dexSicht: x.sicht });
    expect(wieder.bot(alt.id).einstellung.regeln.pflicht!.an).toBe(false);
    neu.beenden();
    wieder.beenden();
  });
});

describe('E290: Pflicht und Last Call', () => {
  it('Abnahme: in einer Stunde ohne passenden Kandidaten kauft jeder laufende Turnier-Bot per Last Call (40 Bots, Crowd-Cap greift)', async () => {
    const x = aufbau();
    const ids = Array.from({ length: 40 }, (_, i) => x.werk.anlegen(ohneKandidat(`grok-${i}`), 'paper', { gruppe: 'turnier' }).id);
    for (let m = 0; m < 60; m++) {
      for (let i = 0; i < 12; i++) x.kurs(M(i), { volH1: 40_000 + i * 1000 });
      await x.schritt(m === 0 ? 1000 : MIN);
    }
    for (const id of ids) {
      const lc = x.log(id).filter((l) => l.aktion === 'buy' && /^last call/.test(l.grund));
      expect(lc.length, x.log(id).map((l) => l.grund).join('\n')).toBeGreaterThanOrEqual(1);
      // erst im Fenster ab Minute 25, und vorher nie gekauft
      expect(lc[0]!.zeit).toBeGreaterThanOrEqual(T0 + 25 * MIN);
      expect(lc[0]!.zeit).toBeLessThan(T0 + 45 * MIN);
      expect(x.trades(id).filter((t) => t.art === 'kauf')).toHaveLength(1);
      expect(x.trades(id)[0]!.sol * SOL).toBeCloseTo(100, 6);
    }
    // Crowd-Cap: höchstens 5 Bots je Coin (3 + 2 Überlauf), offen ≤ 800 $
    const je = x.db.prepare("SELECT mint, COUNT(DISTINCT bot_id) AS n, SUM(sol) AS s FROM trades WHERE art = 'kauf' GROUP BY mint").all() as { mint: string; n: number; s: number }[];
    expect(Math.max(...je.map((j) => j.n))).toBeLessThanOrEqual(5);
    expect(Math.max(...je.map((j) => j.s * SOL))).toBeLessThanOrEqual(800 + 1e-6);
    expect(je.length).toBeGreaterThanOrEqual(8);
    // Kennzahlen: laufende Runde – Last Call gezählt, Pflicht auf Kurs
    const k = x.werk.bot(ids[0]!).kennzahlen.runden!;
    expect(k.aktuell).toMatchObject({ lastCalls: 1, aufKurs: true });
  }, 60_000);

  it('kein Kandidat besteht die harten Sperren → „pflicht verfehlt: …“, höchstens alle 8 min, nur im Fenster', async () => {
    const x = aufbau();
    const bot = x.werk.anlegen(ohneKandidat('pech'));
    for (let m = 0; m < 60; m++) {
      x.kurs(M(1), { liqUsd: 5000 }); // zu wenig Liquidität = harte Sperre
      x.kurs(M(2), { chgH1: null }); // Chase unbekannt … aber ohne maxAenderungH1 keine Sperre
      x.kurs(M(3), { liqUsd: 400_000 });
      await x.schritt(m === 0 ? 1000 : MIN);
    }
    // M(2) besteht die harten Sperren → wird gekauft; ohne M(2):
    const y = aufbau();
    const b2 = y.werk.anlegen(ohneKandidat('pech'));
    for (let m = 0; m < 60; m++) {
      y.kurs(M(1), { liqUsd: 5000 });
      y.kurs(M(3), { liqUsd: 400_000 });
      await y.schritt(m === 0 ? 1000 : MIN);
    }
    const v = y.log(b2.id).filter((l) => /^pflicht verfehlt/.test(l.grund));
    expect(v.map((l) => (l.zeit - T0) / MIN).map(Math.floor)).toEqual([25, 33, 41]);
    expect(v[0]!.grund).toMatch(/pflicht verfehlt: kein Kandidat besteht die harten Sperren \(2 geprüft, z\. B\. 0001: Liquidität/);
    expect(v[0]!.aktion).toBe('hold');
    expect(y.trades(b2.id)).toHaveLength(0);
    expect(x.trades(bot.id).map((t) => t.mint)).toEqual([M(2)]);
  }, 30_000);

  it('Last Call ignoriert minPunkte/weiche Signale, aber nicht Messer/Chase; Einsatz mindestens minUsd', async () => {
    const x = aufbau();
    const e = ohneKandidat('klein');
    const bot = x.werk.anlegen({ ...e, filter: { ...e.filter, maxAenderungH1: 50, ruecksetzer60m: { minProzent: 0, maxProzent: 20 } }, limits: { ...e.limits, einsatzProTradeUsd: 40 } });
    for (let m = 0; m < 30; m++) {
      x.kurs(M(1), { chgH1: 80, tags: ['boost_top'] }); // Chase
      x.kurs(M(2), { preisUsd: m < 10 ? 2 : 1 }); // fallendes Messer: 50 % unter dem 60-min-Hoch
      x.kurs(M(3), { volH1: 1000 });
      await x.schritt(m === 0 ? 1000 : MIN);
    }
    const t = x.trades(bot.id);
    expect(t.map((z) => z.mint)).toEqual([M(3)]);
    expect(t[0]!.sol * SOL).toBeCloseTo(100, 6); // 40 $ Einsatz → Pflicht 100 $
    expect(x.log(bot.id).find((l) => l.aktion === 'buy')!.grund).toMatch(/^last call \(Minute 25 der Runde, 0 von 1000 \$·min\): Platz 1 \(trending, nur harte Sperren\) von 1/);
  }, 30_000);

  it('erfüllt oder auf Kurs → kein Last Call; neue Runde → wieder Pflicht', async () => {
    const x = aufbau();
    const e = starter({ regeln: { ...starter().regeln, pflicht: PFLICHT }, limits: { ...starter().limits, maxOffen: 1 } });
    const bot = x.werk.anlegen(e);
    for (let m = 0; m < 60; m++) {
      x.kurs(M(1));
      await x.schritt(m === 0 ? 1000 : MIN);
    }
    expect(x.log(bot.id).filter((l) => /last call|pflicht verfehlt/.test(l.grund))).toHaveLength(0);
    const r = x.werk.bot(bot.id).kennzahlen.runden!;
    expect(r.aktuell.erfuellt).toBe(true);
  }, 30_000);
});

describe('E290: Ausstiege', () => {
  it('mindestHaltenBisPflicht: Take-Profit erst nach den Dollar-Minuten, Stop-Loss immer', async () => {
    const x = aufbau();
    const e = starter({ regeln: { ...starter().regeln, pflicht: PFLICHT }, ausstieg: { ...starter().ausstieg, stil: 'full', mindestHaltenBisPflicht: true }, limits: { ...starter().limits, maxOffen: 1 } });
    const bot = x.werk.anlegen(e);
    x.kurs(M(1));
    await x.schritt(1000);
    for (let m = 1; m < 10; m++) {
      x.kurs(M(1), { preisUsd: 1.2 });
      await x.schritt();
    }
    expect(x.trades(bot.id)).toHaveLength(1); // TP +20 % wartet (≈ 995 $·min)
    x.kurs(M(1), { preisUsd: 1.2 });
    await x.schritt();
    expect(x.trades(bot.id)[1]!.grund).toMatch(/Take-Profit/);
    // Stop-Loss feuert sofort, auch vor der Pflicht
    const y = aufbau();
    const b2 = y.werk.anlegen(e);
    y.kurs(M(1));
    await y.schritt(1000);
    y.kurs(M(1), { preisUsd: 0.7 });
    await y.schritt();
    expect(y.trades(b2.id)[1]!.grund).toMatch(/Stop-Loss/);
  });

  it('trailAbProzent: Trailing erst scharf, wenn das Hoch so weit über dem Einstieg lag', async () => {
    const lauf = async (trailAb: number) => {
      const x = aufbau();
      const bot = x.werk.anlegen(starter({ ausstieg: { ...starter().ausstieg, runnerTrailProzent: 5, trailAbProzent: trailAb }, limits: { ...starter().limits, maxOffen: 1 } }));
      for (const [i, p] of [1, 1.09, 1.03, 1.2, 1.13].entries()) {
        x.kurs(M(1), { preisUsd: p });
        await x.schritt(i ? MIN : 1000);
      }
      return x.trades(bot.id).slice(0, 3).map((t) => `${t.art}${/Trailing/.test(t.grund) ? ' trail' : ''}`); // danach kauft er neu
    };
    // ohne Schwelle: Hoch 1,09 → Trail bei 1,0355 → 1,03 verkauft
    expect(await lauf(0)).toEqual(['kauf', 'verkauf', 'verkauf trail']);
    // mit 10 %: erst nach 1,2 scharf → bei 1,13 (< 1,14) raus
    const t = await lauf(10);
    expect(t).toEqual(['kauf', 'verkauf', 'verkauf trail']);
    const x = aufbau();
    const bot = x.werk.anlegen(starter({ ausstieg: { ...starter().ausstieg, runnerTrailProzent: 5, trailAbProzent: 10 }, limits: { ...starter().limits, maxOffen: 1 } }));
    for (const [i, p] of [1, 1.09, 1.03].entries()) {
      x.kurs(M(1), { preisUsd: p });
      await x.schritt(i ? MIN : 1000);
    }
    expect(x.trades(bot.id)).toHaveLength(2); // nach dem Teil-TP nicht getrailt
  });

  it('glockeZurRunde: offen zum Ende der Runde verkauft statt nach maxHaltMinuten; Runden-Bilanz', async () => {
    const x = aufbau();
    const bot = x.werk.anlegen(starter({ regeln: { ...starter().regeln, pflicht: PFLICHT }, ausstieg: { ...starter().ausstieg, takeProfit: [{ beiProzent: 50, verkaufProzent: 100 }], maxHaltMinuten: 30, glockeZurRunde: true }, limits: { ...starter().limits, maxOffen: 1 } }));
    for (let m = 0; m < 60; m++) {
      x.kurs(M(1), { preisUsd: 1 + m / 1000 });
      await x.schritt(m === 0 ? 1000 : MIN);
    }
    expect(x.trades(bot.id)).toHaveLength(1); // 30 min Haltedauer gilt nicht
    x.kurs(M(1), { preisUsd: 1.06 });
    await x.schritt();
    const t = x.trades(bot.id);
    expect(t[1]!.grund).toMatch(/Glocke: Rundenende \(\+\d\.\d %\)/);
    for (let m = 0; m < 61; m++) {
      x.kurs(M(1), { preisUsd: 1.06 });
      await x.schritt();
    }
    const r = x.werk.bot(bot.id).kennzahlen.runden!;
    expect(r.anzahl).toBe(2);
    expect(r.letzte[1]).toMatchObject({ beginn: T0, erfuellt: true, trades: 1 });
    expect(r.letzte[1]!.nettoUsd).toBeGreaterThan(3);
    expect(r.letzte[0]).toMatchObject({ beginn: T0 + 60 * MIN, erfuellt: true, trades: 1 });
    expect(r.imPlus).toBeGreaterThanOrEqual(1);
    expect(r.pflichtErfuellt).toBe(2);
    expect(rundenText(r)).toMatch(/Runden \(60 min\): Netto je Runde .* · \d\/2 im Plus · Pflicht erfüllt 2\/2 · jetzt Minute \d+/);
  }, 30_000);
});

describe('E290: Crowd-Cap und junge Coins', () => {
  it('höchstens 3 Bots je Coin und Runde; Bot mit offener Pflicht darf als 4./5. mit höchstens 150 $; ohne Pflicht kein Überlauf', async () => {
    const x = aufbau();
    const mitPflicht = (i: number) => starter({ name: `p${i}`, regeln: { ...starter().regeln, pflicht: PFLICHT }, limits: { ...starter().limits, einsatzProTradeUsd: 200 } });
    const ids = Array.from({ length: 6 }, (_, i) => x.werk.anlegen(mitPflicht(i), 'paper', { gruppe: 'turnier' }).id);
    const ohne = x.werk.anlegen(starter({ name: 'frei' }), 'paper', { gruppe: 'turnier' }).id;
    // hohe Kappe je Coin, damit nur die Bot-Zahl greift
    x.werk.gruppeEinstellen('turnier', { crowd: { maxUsdJeCoin: 5000 } });
    x.kurs(M(1));
    await x.schritt(1000);
    const usd = (id: string) => x.trades(id).reduce((s, t) => s + (t.art === 'kauf' ? t.sol * SOL : 0), 0);
    expect(ids.map(usd)).toEqual([200, 200, 200, 150, 150, 0].map((v) => expect.closeTo(v, 6)));
    expect(usd(ohne)).toBe(0);
    expect(x.log(ids[5]!).at(-1)!.grund).toMatch(/Crowd-Cap: schon 5 Bots der Gruppe in 0001 diese Runde/);
    expect(x.log(ohne).at(-1)!.grund).toMatch(/Crowd-Cap: schon 5 Bots/);
  });

  it('höchstens 800 $ offene Kosten je Coin: Kauf auf den Rest gekürzt, dann gesperrt; Bots außerhalb der Gruppe zählen nicht', async () => {
    const x = aufbau();
    const e = (i: number) => starter({ name: `g${i}`, limits: { ...starter().limits, budgetUsd: 2000, einsatzProTradeUsd: 300 } });
    const ids = Array.from({ length: 4 }, (_, i) => x.werk.anlegen(e(i), 'paper', { gruppe: 'turnier' }).id);
    const fremd = x.werk.anlegen(e(9)).id;
    x.kurs(M(1));
    await x.schritt(1000);
    const usd = (id: string) => x.trades(id).reduce((s, t) => s + (t.art === 'kauf' ? t.sol * SOL : 0), 0);
    expect(ids.map(usd)).toEqual([300, 300, 200, 0].map((v) => expect.closeTo(v, 6)));
    expect(x.log(ids[2]!).at(-1)!.grund).toMatch(/Crowd-Cap: noch 200 \$ frei/);
    expect(usd(fremd)).toBeCloseTo(300, 6);
  });

  it('Gruppen-Einstellung über den Server: Standard, Teile zusammenführen, streng prüfen', async () => {
    const x = aufbau();
    const app = kryptoServer(x.werk, G);
    const h = { authorization: `Bearer ${G}` };
    expect((await app.inject({ method: 'GET', url: '/gruppen/turnier/einstellung', headers: h })).json()).toEqual(KRYPTO_GRUPPE_STANDARD);
    const r = await app.inject({ method: 'PUT', url: '/gruppen/turnier/einstellung', headers: h, payload: { einstellung: { crowd: { ueberlauf: { maxUsd: 120 } }, llmTagUsd: 8 } } });
    expect(r.statusCode, r.body).toBe(200);
    expect(r.json().nachher).toEqual({ ...KRYPTO_GRUPPE_STANDARD, llmTagUsd: 8, crowd: { ...KRYPTO_GRUPPE_STANDARD.crowd, ueberlauf: { maxBots: 5, maxUsd: 120 } } });
    for (const falsch of [{ llmTagUsd: 60 }, { crowd: { maxBotsJeCoin: 4, ueberlauf: { maxBots: 3 } } }, { extra: 1 }]) {
      expect((await app.inject({ method: 'PUT', url: '/gruppen/turnier/einstellung', headers: h, payload: { einstellung: falsch } })).statusCode).toBe(400);
    }
    expect((await app.inject({ method: 'GET', url: '/gruppen/andere/einstellung', headers: h })).statusCode).toBe(400);
    expect(x.werk.uebersicht().gruppen!.turnier!.llmTagUsd).toBe(8);
  });

  it('junge Coins: Stil erzwungen, Einsatz höchstens maxUsd', async () => {
    const x = aufbau();
    const e = starter({ filter: { ...starter().filter, jungeCoins: { unterMinuten: 120, stil: 'full', maxUsd: 250 } }, limits: { ...starter().limits, einsatzProTradeUsd: 300 } });
    const bot = x.werk.anlegen(e);
    x.kurs(M(1), { erstellt: T0 - 30 * MIN, tags: ['boost_top'] });
    x.kurs(M(2), { volH1: 1 });
    await x.schritt(1000);
    await x.schritt();
    const pos = x.db.prepare('SELECT mint, einsatz_sol, dex_json FROM positionen ORDER BY geoeffnet').all() as { mint: string; einsatz_sol: number; dex_json: string }[];
    const jung = pos.find((p) => p.mint === M(1))!;
    const alt = pos.find((p) => p.mint === M(2))!;
    expect(jung.einsatz_sol * SOL).toBeCloseTo(250, 6);
    expect(JSON.parse(jung.dex_json)).toMatchObject({ stil: 'full', jung: true, tpVerkaufProzent: 100, kostenUsd: expect.closeTo(250, 6) });
    expect(alt.einsatz_sol * SOL).toBeCloseTo(300, 6);
    expect(JSON.parse(alt.dex_json)).toMatchObject({ stil: 'split', tpVerkaufProzent: 50 });
  });
});

describe('E290: LLM-Budget', () => {
  it('Turnier-Bot schickt sein Budget und den Gruppen-Deckel mit; die Pflicht steht im Brief', async () => {
    const anfragen: LlmAnfrage[] = [];
    const x = aufbau({ llm: async (a) => (anfragen.push(a), { action: 'hold', token: M(1), confidence: 0.2, reason: 'abwarten' }) });
    const e = starter({ art: 'turnier', prompt: 'Ich bin vorsichtig und frech.', regeln: { ...starter().regeln, pflicht: PFLICHT }, limits: { ...starter().limits, llmBudgetUsdTag: 0.5 } });
    x.werk.anlegen(e, 'paper', { gruppe: 'turnier' });
    x.werk.anlegen({ ...e, name: 'ohne', limits: { ...e.limits, llmBudgetUsdTag: undefined } });
    x.kurs(M(1));
    await x.schritt(1000);
    expect(anfragen.map((a) => a.budget)).toEqual([{ jeBotUsd: 0.5, gruppeUsd: 5 }, { jeBotUsd: 0.1 }]);
    expect(String(anfragen[0]!.daten.pflicht)).toMatch(/Pflicht offen \(0 von 1000 \$·min, Kauf ≥ 100 \$ nötig; sonst Last Call ab Minute 25\)/);
  });

  it('Dorf: Budget je Bot (≤ 1 $) und Gruppen-Deckel (≤ 50 $) – zu große Werte abgelehnt, Verbrauch in der Übersicht', async () => {
    const klient: ModellKlient = {
      async streamen(params) {
        return {
          id: 'm', type: 'message', role: 'assistant', model: String((params as { model: string }).model),
          content: [{ type: 'text', text: JSON.stringify({ action: 'hold', token: 'MINT', confidence: 0.2, reason: 'nein' }), citations: null }],
          stop_reason: 'end_turn',
          usage: { input_tokens: 20_000, output_tokens: 100, cache_read_input_tokens: 0, cache_creation_input_tokens: 0 },
        } as unknown as BetaMessage;
      },
    };
    const d = await testDorf({ env: { KRYPTO_GEHEIMNIS: G }, ki: () => klient });
    const id = '11111111-2222-4333-8444-000000000001';
    const post = (budget: unknown) => d.intern.inject({ method: 'POST', url: '/intern/krypto/bewerten', headers: { authorization: `Bearer ${G}` }, payload: { botId: id, botName: 'grok-1', prompt: 'Frech.', art: 'turnier', budget, daten: {} } });
    expect((await post({ jeBotUsd: 2 })).statusCode).toBe(400);
    expect((await post({ jeBotUsd: 0.5, gruppeUsd: 60 })).statusCode).toBe(400);
    expect((await post({ jeBotUsd: 0.5, extra: 1 })).statusCode).toBe(400);
    // Bot-Budget 0,03 $: nach wenigen Aufrufen 429 mit dem eigenen Betrag
    let s = 200;
    for (let i = 0; i < 50 && s === 200; i++) s = (await post({ jeBotUsd: 0.03, gruppeUsd: 5 })).statusCode;
    expect(s).toBe(429);
    expect((await post({ jeBotUsd: 0.03, gruppeUsd: 5 })).json().fehler).toMatch(/0\.03 \$/);
    // Gruppen-Deckel unter dem Verbrauch → Tagesdeckel
    expect((await post({ jeBotUsd: 1, gruppeUsd: 0.01 })).json().fehler).toMatch(/Tagesdeckel Turnier erreicht \(0\.01 \$/);
    const { mitLlmVerbrauch } = await import('../src/krypto-dorf.js');
    const u = mitLlmVerbrauch({ verbunden: true, notaus: false, datenOnline: true, beobachtet: 0, solUsd: SOL, bots: [{ id, gruppe: 'turnier' } as never], gruppen: { turnier: KRYPTO_GRUPPE_STANDARD } }, d.db, d.uhr);
    expect(u.gruppen!.turnier!.llmHeuteUsd).toBeGreaterThan(0.03);
    expect(u.gruppen!.turnier!.llmJeBotUsd![id]).toBe(u.gruppen!.turnier!.llmHeuteUsd);
  }, 60_000);
});

describe('E290: Backtest', () => {
  it('Abnahme: Turnier-Bot über 6 h zeigt die Pflicht-Käufe (Last Call) je Runde', async () => {
    const db = kryptoDb(':memory:');
    const tok = db.prepare('INSERT INTO dex_tokens (mint, symbol, name, pool, dex, labels, erstellt, zuerst, zuletzt) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)');
    const kurs = db.prepare('INSERT INTO dex_kurse (mint, zeit, preis_usd, sol_usd, liq_usd, mcap, fdv, vol_m5, vol_h1, chg_m5, chg_h1, kaeufe_m5, verkaeufe_m5, tx_h1, tags) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)');
    const minuten = 6 * 60;
    db.transaction(() => {
      for (let i = 0; i < 20; i++) {
        tok.run(M(i), `T${i}`, `T${i}`, `P${i}`, 'raydium', '', T0 - 86_400_000, T0, T0 + minuten * MIN);
        for (let t = 0; t < minuten; t++) kurs.run(M(i), T0 + t * MIN + i * 100, 1 + 0.03 * Math.sin(i + t / 9), SOL, 30_000 + i * 2000, 400_000, 400_000, 3000, 30_000 + i, 0.5, 2, 20, 10, 300, '');
      }
    })();
    const bt = new Backtests({ db, jetzt: () => T0 });
    // wie im Turnier: Glocke zur Runde – sonst bleiben die Positionen bei ±3 % offen und maxOffen sperrt
    const e = ohneKandidat('grok-pflicht');
    const j = await bt.fertig(bt.starten({ ...e, ausstieg: { ...e.ausstieg, glockeZurRunde: true, mindestHaltenBisPflicht: true, trailAbProzent: 10 } }).id);
    expect(j.status, j.fehler).toBe('fertig');
    const r = j.ergebnis!;
    expect(r.pflichtKaeufe).toBeGreaterThanOrEqual(5);
    expect(r.kennzahlen.runden!.anzahl).toBeGreaterThanOrEqual(5);
    expect(r.kennzahlen.runden!.pflichtErfuellt).toBeGreaterThanOrEqual(5);
    expect(r.trades.filter((t) => t.art === 'kauf').length).toBe(r.pflichtKaeufe);
  }, 60_000);
});

describe('E290: Werkzeuge', () => {
  it('hafen_gruppe_einstellen mit Rückgängig; hafen_uebersicht zeigt Crowd-Cap, LLM-Verbrauch und Runden', async () => {
    const x = aufbau();
    const app = kryptoServer(x.werk, G);
    const holen = (async (url: string, init: RequestInit = {}) => {
      const u = new URL(url);
      const r = await app.inject({ method: (init.method ?? 'GET') as 'GET', url: u.pathname + u.search, headers: Object.fromEntries(new Headers(init.headers).entries()), ...(init.body ? { payload: String(init.body) } : {}) });
      return new Response(r.body, { status: r.statusCode, headers: { 'content-type': 'application/json' } });
    }) as unknown as typeof fetch;
    x.werk.anlegen(ohneKandidat('grok-1'), 'paper', { gruppe: 'turnier' });
    const d = await testDorf({ env: { KRYPTO_GEHEIMNIS: G }, hafenHolen: holen });
    const w = (n: string, e: unknown) => `<<werkzeug ${n} ${JSON.stringify(e)}>>`;
    fs.writeFileSync(path.join(d.vault.wurzel, 'Hafen/aktionen/test.md'), `---\nname: test\nwerkzeuge: [hafen]\n---\n${[w('hafen_gruppe_einstellen', { gruppe: 'turnier', einstellung: { crowd: { maxBotsJeCoin: 4 } } }), w('hafen_gruppe_einstellen', { gruppe: 'turnier', einstellung: { llmTagUsd: 99 } }), w('hafen_uebersicht', {})].join('\n')}\n`);
    const r = await d.agenten.aktionStarten('Hafen/test', {});
    await d.agenten.leerlauf();
    const t = d.agenten.chatDetail(r.chatId).nachrichten.filter((n) => n.rolle === 'werkzeug').map((n) => n.text);
    expect(t[0]).toMatch(/Gruppe turnier eingestellt – jetzt: .*"maxBotsJeCoin":4/);
    expect(t[1]).toMatch(/llmTagUsd/);
    expect(x.werk.gruppenEinstellung('turnier').llmTagUsd).toBe(5);
    expect(t[2]).toMatch(/Crowd-Cap 4 Bots\/800 \$ je Coin und Runde \(Überlauf bis 5 Bots à 150 \$\) · LLM heute 0,00 \$ von 5,00 \$/);
    expect(t[2]).toMatch(/Runden \(60 min\): noch keine abgeschlossen · jetzt Minute 0: Pflicht offen/);
    expect(t[2]).toMatch(/LLM 0,00 \$\/0,10 \$/);
    const offen = d.agenten.rueckgaengig.liste().find((e) => e.art === 'hafen_gruppe_eingestellt')!;
    await d.agenten.rueckgaengig.zuruecknehmen(offen.id);
    expect(x.werk.gruppenEinstellung('turnier').crowd.maxBotsJeCoin).toBe(3);
  }, 60_000);
});
