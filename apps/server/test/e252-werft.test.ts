import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { KRYPTO_BANDIT_STANDARD, KRYPTO_STANDARD, KRYPTO_VORLAGEN, type KryptoBot, type KryptoEinstellung } from '@dorf/shared';
import { TestUhr } from '../src/uhr.js';
import { Kryptowerk, kryptoDb, type KDB } from '../src/krypto/motor.js';
import { kryptoServer } from '../src/krypto/server.js';
import { Backtests } from '../src/krypto/backtest.js';
import { einstellungPruefen } from '../src/krypto/einstellung.js';
import { pruefen } from '../src/krypto/bewertung.js';
import { K, START_TOKEN } from '../src/krypto/kurve.js';
import { armSchaetzung, banditLernen, banditStaende, banditZiehen, besteWahrscheinlichkeiten, KURVE_RESTTOKEN, kurveFortschritt, profilBauen, sigmaProzent } from '../src/krypto/werft.js';
import type { DexScreener, RugCheck, Schnappschuss } from '../src/krypto/quellen.js';
import { zufallAus } from '../src/krypto/muster/rl.js';
import { testDorf } from './hilfen.js';

/** E252: Werft – Kurven-Fortschritt, Stopps nach Schwankung, Zeit-Stopp, Schwarm, Lern-Bot (Thompson Sampling), Vorlagen, Agenten-Werkzeuge */
const einstellung = (e: Partial<KryptoEinstellung> = {}): KryptoEinstellung => ({ ...structuredClone(KRYPTO_STANDARD), name: 'E252', ...e });
const MINT = 'FNzXkQwLWzRm6Z1jJT9gnVH2pHiKiYLw3Ry1btY5KvLU';

function snap(mint: string, zeit: number, preis: number): Schnappschuss {
  return { mint, zeit, symbol: 'ECHT', name: 'Echt', dex: 'pumpfun', preisSol: preis, preisUsd: preis * 140, marktwertUsd: preis * 1e9 * 140, volumenUsdM5: 20_000, kaeufeM5: 80, verkaeufeM5: 30, aenderungM5: 12, aenderungH1: null, poolSol: null, poolToken: null };
}

function aufbau() {
  const uhr = new TestUhr();
  const db: KDB = kryptoDb(':memory:');
  const kurs = { p: 4e-8 };
  const dex = { async paare(m: string[]) { return { schnappschuesse: m.map((x) => snap(x, uhr.jetzt(), kurs.p)), solUsd: 140 }; } } as unknown as DexScreener;
  const rug = { bereit: () => true, async bericht() { return { zeit: uhr.jetzt(), scoreNormiert: 5, risiken: [] }; } } as unknown as RugCheck;
  const werk = new Kryptowerk({ db, uhr, dex, rug, zufall: () => 0.99 });
  const schritt = async (ms: number) => {
    uhr.vor(ms);
    await werk.takt();
  };
  const start = async (e: KryptoEinstellung) => {
    const bot = werk.anlegen(e);
    werk.neuerToken({ mint: MINT, txType: 'create', initialBuy: 20_000_000, solAmount: 0.6, name: 'Echt', symbol: 'ECHT' } as never, uhr.jetzt());
    uhr.vor(68_000);
    await schritt(1000);
    return bot;
  };
  const entscheidungen = (id: string, aktion: string) => werk.protokoll(id).entscheidungen.filter((z) => z.aktion === aktion);
  return { uhr, db, werk, kurs, schritt, start, entscheidungen };
}

describe('Werft: reine Bausteine (E252)', () => {
  it('Kurven-Fortschritt: Start 0 %, Abschluss 100 %, dazwischen monoton', () => {
    expect(kurveFortschritt(30 / START_TOKEN)).toBeCloseTo(0, 6);
    expect(kurveFortschritt(K / KURVE_RESTTOKEN ** 2)).toBeCloseTo(100, 6);
    const a = kurveFortschritt(4e-8)!;
    const b = kurveFortschritt(1.5e-7)!;
    expect(a).toBeGreaterThan(0);
    expect(b).toBeGreaterThan(a);
    expect(kurveFortschritt(0)).toBeNull();
  });

  it('Schwankung erst ab 8 Ticks; ruhiger Kurs kleiner als wilder', () => {
    const t0 = 1_000_000;
    expect(sigmaProzent([{ zeit: t0, preis: 1 }], t0)).toBeNull();
    const ruhig = Array.from({ length: 30 }, (_, i) => ({ zeit: t0 + i * 1000, preis: 1 + (i % 2) * 0.001 }));
    const wild = Array.from({ length: 30 }, (_, i) => ({ zeit: t0 + i * 1000, preis: 1 + (i % 2) * 0.05 }));
    expect(sigmaProzent(ruhig, t0 + 30_000)!).toBeLessThan(sigmaProzent(wild, t0 + 30_000)!);
  });

  it('Profil: Stopps nach Schwankung (3–60 %), Take-Profit skaliert, Zeit-Stopp; Variante des Lern-Bots', () => {
    const e = einstellung({ ausstieg: { ...KRYPTO_STANDARD.ausstieg, volatil: { an: true, slFaktor: 2, tpFaktor: 3 }, zeitStopp: { minuten: 5, minPlusProzent: 2 } } });
    const p = profilBauen(e, null, 10);
    expect(p.stopLossProzent).toBe(20);
    expect(p.trailingProzent).toBe(20);
    expect(p.takeProfit.map((t) => t.beiProzent)).toEqual([30, 90]); // 50/150 → erste bei 3 × 10
    expect(p.zeitStopp).toEqual({ minuten: 5, minPlusProzent: 2 });
    expect(profilBauen(e, null, 100).stopLossProzent).toBe(60);
    expect(profilBauen(e, null, null).stopLossProzent).toBe(KRYPTO_STANDARD.ausstieg.stopLossProzent); // ohne Ticks: wie eingestellt
    const arm = KRYPTO_BANDIT_STANDARD.arme[0]!;
    expect(profilBauen(einstellung(), arm, null)).toMatchObject({ arm: arm.name, stopLossProzent: arm.stopLossProzent, maxHaltMinuten: arm.maxHaltMinuten });
  });

  it('Thompson Sampling: lernt die bessere Variante, gibt den anderen weiter Chancen', () => {
    const db = kryptoDb(':memory:');
    const b = { vorwissen: 3, arme: KRYPTO_BANDIT_STANDARD.arme.slice(0, 2) };
    for (let i = 0; i < 30; i++) {
      banditLernen(db, 'x', b.arme[0]!.name, 8 + (i % 5));
      banditLernen(db, 'x', b.arme[1]!.name, -6 + (i % 4));
    }
    const st = banditStaende(db, 'x', b);
    expect(armSchaetzung(st[0]!, 3).mittel).toBeGreaterThan(armSchaetzung(st[1]!, 3).mittel);
    const z = zufallAus(7);
    const wahl = Array.from({ length: 200 }, () => banditZiehen(st, 3, z).index);
    expect(wahl.filter((i) => i === 0).length).toBeGreaterThan(180);
    const p = besteWahrscheinlichkeiten(st, 3);
    expect(p[0]!).toBeGreaterThan(0.9);
    expect(p[0]! + p[1]!).toBeCloseTo(1, 6);
    // ohne Daten: beide offen
    const leer = besteWahrscheinlichkeiten(banditStaende(db, 'neu', b), 3);
    expect(Math.min(...leer)).toBeGreaterThan(0.3);
  });

  it('Einstellung: Lern-Bot bekommt Standard-Varianten, doppelte Namen und verdrehte Kurve abgelehnt; alte Bots unverändert gültig', () => {
    const e = einstellungPruefen({ ...einstellung(), art: 'bandit' });
    expect(e.bandit!.arme).toHaveLength(KRYPTO_BANDIT_STANDARD.arme.length);
    const arm = KRYPTO_BANDIT_STANDARD.arme[0]!;
    expect(() => einstellungPruefen({ ...einstellung(), art: 'bandit', bandit: { vorwissen: 3, arme: [arm, arm] } })).toThrow(/eindeutige Namen/);
    expect(() => einstellungPruefen({ ...einstellung(), filter: { ...KRYPTO_STANDARD.filter, kurveMinProzent: 80, kurveMaxProzent: 20 } })).toThrow(/Kurven-Fortschritt/);
    const alt = einstellungPruefen(einstellung());
    expect(alt.filter.kurveMinProzent).toBe(0);
    expect(alt.regeln.schwarm?.an).toBe(false);
    expect(alt.ausstieg.volatil?.an).toBe(false);
    expect(alt.ausstieg.zeitStopp?.minuten).toBe(0);
    for (const v of KRYPTO_VORLAGEN) expect(() => einstellungPruefen(v.einstellung(KRYPTO_STANDARD))).not.toThrow();
    expect(KRYPTO_STANDARD.art).toBe('regeln'); // Vorlagen verändern den Standard nicht
  });

  it('Bewertung: Kurven-Filter sperrt außerhalb, Schwarm zählt Punkte und sperrt mit Pflicht', () => {
    const t = { mint: MINT, symbol: 'X', name: 'X', erstellt: 0, devToken: 0, creator: null };
    const s = snap(MINT, 70_000, 4e-8);
    const k = kurveFortschritt(4e-8)!;
    const drin = pruefen(einstellung({ filter: { ...KRYPTO_STANDARD.filter, kurveMinProzent: 0, kurveMaxProzent: Math.ceil(k) + 1 } }), t, s, null, 70_000);
    expect(drin.find((x) => x.schluessel === 'kurve')).toMatchObject({ sperre: false });
    const draussen = pruefen(einstellung({ filter: { ...KRYPTO_STANDARD.filter, kurveMinProzent: 60, kurveMaxProzent: 95 } }), t, s, null, 70_000);
    expect(draussen.find((x) => x.schluessel === 'kurve')).toMatchObject({ sperre: true });
    const sw = einstellung({ regeln: { ...KRYPTO_STANDARD.regeln, schwarm: { an: true, minBots: 2, minuten: 10, pflicht: true } } });
    expect(pruefen(sw, t, s, null, 70_000, null, { schwarm: 1 }).find((x) => x.schluessel === 'schwarm')).toMatchObject({ sperre: true, punkte: 10 });
    expect(pruefen(sw, t, s, null, 70_000, null, { schwarm: 3 }).find((x) => x.schluessel === 'schwarm')).toMatchObject({ sperre: false, punkte: 30 });
    expect(pruefen(einstellung(), t, s, null, 70_000).some((x) => x.schluessel === 'kurve' || x.schluessel === 'schwarm')).toBe(false);
  });
});

describe('Werft im Kryptowerk (E252)', () => {
  const arme = [
    { name: 'Eng', minPunkte: 0, takeProfit: [{ beiProzent: 50, verkaufProzent: 100 }], stopLossProzent: 10, trailingProzent: 0, maxHaltMinuten: 60 },
    { name: 'Weit', minPunkte: 0, takeProfit: [{ beiProzent: 80, verkaufProzent: 100 }], stopLossProzent: 40, trailingProzent: 0, maxHaltMinuten: 60 },
  ];

  it('Lern-Bot: kauft mit gezogener Variante (Profil gespeichert), verkauft nach deren Stopp und lernt die Rendite', async () => {
    const x = aufbau();
    const bot = await x.start(einstellung({ art: 'bandit', bandit: { vorwissen: 3, arme }, regeln: { ...KRYPTO_STANDARD.regeln, minPunkte: 100 } }));
    const kauf = x.entscheidungen(bot.id, 'buy');
    expect(kauf).toHaveLength(1);
    expect(kauf[0]!.grund).toMatch(/🎰 (Eng|Weit) \(TP \+\d+ % · SL −\d+ % · ≤ 60 min\)/);
    await x.schritt(3000);
    const pos = x.db.prepare('SELECT profil_json FROM positionen WHERE bot_id = ?').get(bot.id) as { profil_json: string };
    const prof = JSON.parse(pos.profil_json) as { arm: string; stopLossProzent: number };
    expect(['Eng', 'Weit']).toContain(prof.arm);
    // Kurs fällt 45 % → Stopp der Variante
    x.kurs.p = 4e-8 * 0.55;
    await x.schritt(3000);
    await x.schritt(3000);
    const t = x.werk.terminal(bot.id);
    expect(t.lage).toBe('FLAT');
    const lern = t.werft!.bandit!;
    expect(lern.trades).toBe(1);
    const a = lern.arme.find((y) => y.name === prof.arm)!;
    expect(a.n).toBe(1);
    expect(a.ziehungen).toBe(1);
    expect(a.mittelProzent).toBeLessThan(0);
    expect(x.werk.protokoll(bot.id).trades.some((z) => z.art === 'verkauf' && /Stop-Loss/.test(z.grund))).toBe(true);
    // zurücksetzen
    expect(x.werk.lernstandZuruecksetzen(bot.id).geloescht).toBe(1); // nur die gezogene Variante hat eine Zeile
    expect(x.werk.terminal(bot.id).werft!.bandit!.trades).toBe(0);
    expect(() => x.werk.lernstandZuruecksetzen(x.werk.anlegen(einstellung()).id)).toThrow(/Lern-Bots/);
    x.werk.beenden();
  });

  it('Zeit-Stopp verkauft einen Trade, der nicht läuft; Terminal zeigt Bausteine und Profil', async () => {
    const x = aufbau();
    const bot = await x.start(einstellung({ regeln: { ...KRYPTO_STANDARD.regeln, minPunkte: 0 }, ausstieg: { ...KRYPTO_STANDARD.ausstieg, zeitStopp: { minuten: 1, minPlusProzent: 5 } } }));
    await x.schritt(3000);
    const w = x.werk.terminal(bot.id).werft!;
    expect(w.bausteine.join(' ')).toMatch(/Zeit-Stopp 1 min < 5 %/);
    expect(w.positionen).toHaveLength(1);
    expect(w.positionen[0]!.zeitStopp).toMatch(/min · < 5 %/);
    expect(w.positionen[0]!.kurveProzent).toBeGreaterThan(0);
    await x.schritt(61_000);
    await x.schritt(3000);
    expect(x.werk.protokoll(bot.id).trades.some((z) => z.art === 'verkauf' && /Zeit-Stopp/.test(z.grund))).toBe(true);
    x.werk.beenden();
  });

  it('Schwarm: zählt Käufe anderer Bots (eigene nicht), Terminal zeigt sie', async () => {
    const x = aufbau();
    const a = await x.start(einstellung({ name: 'A', regeln: { ...KRYPTO_STANDARD.regeln, minPunkte: 0 } }));
    await x.schritt(3000);
    const b = x.werk.anlegen(einstellung({ name: 'B', regeln: { ...KRYPTO_STANDARD.regeln, schwarm: { an: true, minBots: 1, minuten: 10, pflicht: true } } }));
    expect(x.werk.schwarmZahl(MINT, b.id, 10)).toBe(1);
    expect(x.werk.schwarmZahl(MINT, a.id, 10)).toBe(0);
    expect(x.werk.terminal(b.id).werft!.schwarm).toEqual([{ mint: MINT, symbol: 'ECHT', bots: 1 }]);
    x.uhr.vor(11 * 60_000);
    expect(x.werk.schwarmZahl(MINT, b.id, 10)).toBe(0);
    x.werk.beenden();
  });

  it('Backtest: Lern-Bots erlaubt; Vortrainieren nur mit Lern-Bot und denselben Varianten', () => {
    const x = aufbau();
    const lern = x.werk.anlegen(einstellung({ art: 'bandit', bandit: { vorwissen: 3, arme } }));
    const regel = x.werk.anlegen(einstellung());
    const bt = new Backtests({ db: x.db });
    expect(() => bt.starten(einstellung({ art: 'bandit', bandit: { vorwissen: 3, arme } }))).toThrow(/Aufzeichnungen/);
    expect(() => bt.starten(einstellung(), { lernenFuer: lern.id })).toThrow(/nur mit Lern-Bots/);
    expect(() => bt.starten(einstellung({ art: 'bandit' }), { lernenFuer: lern.id })).toThrow(/denselben Varianten/);
    expect(() => bt.starten(einstellung({ art: 'bandit', bandit: { vorwissen: 3, arme } }), { lernenFuer: regel.id })).toThrow(/denselben Varianten/);
    x.werk.beenden();
  });
});

describe('Werft für Agenten (E252)', () => {
  const G = 'g'.repeat(40);
  const w = (n: string, e: unknown) => `<<werkzeug ${n} ${JSON.stringify(e)}>>`;
  it('hafen_vorlagen, anlegen aus Vorlage, hafen_lernbot lesen/zurücksetzen/vortrainieren (geprüft), Backtest mit Lern-Bot', async () => {
    const uhr = new TestUhr();
    const db = kryptoDb(':memory:');
    const werk = new Kryptowerk({ db, uhr, dex: { async paare() { return { schnappschuesse: [], solUsd: 140 }; } } as never, rug: { bereit: () => true } as never });
    const app = kryptoServer(werk, G, new Backtests({ db }));
    const holen = (async (url: string, init: RequestInit = {}) => {
      const u = new URL(url);
      const r = await app.inject({ method: (init.method ?? 'GET') as 'GET', url: u.pathname + u.search, headers: Object.fromEntries(new Headers(init.headers).entries()), ...(init.body ? { payload: String(init.body) } : {}) });
      return new Response(r.body, { status: r.statusCode, headers: { 'content-type': 'application/json' } });
    }) as unknown as typeof fetch;
    const d = await testDorf({ env: { KRYPTO_GEHEIMNIS: G }, hafenHolen: holen });
    fs.writeFileSync(
      path.join(d.vault.wurzel, 'Hafen/aktionen/test.md'),
      `---\nname: test\nwerkzeuge: [hafen]\n---\n${[
        w('hafen_vorlagen', {}),
        w('hafen_bot_anlegen', { vorlage: 'lerner', einstellung: { name: 'HM Lerner' }, starten: false }),
        w('hafen_bot_anlegen', { vorlage: 'abschluss' }),
        w('hafen_bot_anlegen', { vorlage: 'gibtsnicht' }),
        w('hafen_lernbot', { bot: 'HM Lerner', aktion: 'lesen' }),
        w('hafen_lernbot', { bot: 'HM Lerner', aktion: 'zuruecksetzen' }),
        w('hafen_lernbot', { bot: 'Abschluss-Jäger', aktion: 'lesen' }),
        w('hafen_lernbot', { bot: 'HM Lerner', aktion: 'vortrainieren' }),
        w('hafen_backtest', { bot: 'HM Lerner' }),
      ].join('\n')}\n`,
    );
    const r = await d.agenten.aktionStarten('Hafen/test', {});
    await d.agenten.leerlauf();
    const t = d.agenten.chatDetail(r.chatId).nachrichten.filter((n) => n.rolle === 'werkzeug').map((n) => n.text);
    expect(t[0]).toMatch(/Abschluss-Jäger \[abschluss\]/);
    expect(t[0]).toMatch(/Bandit-Lerner \[lerner\]/);
    expect(t[0]).toMatch(/Standard-Varianten des Lern-Bots/);
    expect(t[1]).toMatch(/HM Lerner angelegt/);
    expect(t[2]).toMatch(/Abschluss-Jäger angelegt/);
    expect(t[3]).toMatch(/Keine Vorlage „gibtsnicht“/);
    expect(t[4]).toMatch(/Lernstand: 0 geschlossene Trades/);
    expect(t[5]).toMatch(/Lernstand gelöscht/);
    expect(t[6]).toMatch(/kein Lern-Bot/);
    expect(t[7]).toMatch(/Aufzeichnungen/); // ohne Aufzeichnung kein Vortraining
    expect(t[8]).toMatch(/Aufzeichnungen/); // Lern-Bots dürfen in den Backtest (scheitern hier nur an fehlenden Daten)
    const bots = (await (await holen('http://x/uebersicht', { headers: { authorization: `Bearer ${G}` } })).json()) as { bots: KryptoBot[] };
    const lerner = bots.bots.find((b) => b.einstellung.name === 'HM Lerner')!;
    expect(lerner.einstellung.art).toBe('bandit');
    expect(lerner.einstellung.bandit!.arme).toHaveLength(KRYPTO_BANDIT_STANDARD.arme.length);
    const abschluss = bots.bots.find((b) => b.einstellung.name === 'Abschluss-Jäger')!;
    expect(abschluss.einstellung.filter.kurveMinProzent).toBe(60);
    expect(abschluss.einstellung.ausstieg.volatil?.an).toBe(true);
    werk.beenden();
  });
});
