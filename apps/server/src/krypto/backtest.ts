// E228: Backtest – eine Strategie auf den Aufzeichnungen des Kryptowerks (neue Tokens, Kurs-Schnappschüsse, RugCheck-
// Berichte, E237: Echtzeit-Ticks). Es läuft DIESELBE Maschine wie im Paper Trading (gleiche Filter, gleiches Gate, gleiche
// Gebühren, Slippage, Verzögerung, Fehlschläge), nur mit schneller Uhr. Kein Blick in die Zukunft: ein Kurs, Tick oder
// Rug-Bericht zählt erst ab seiner Zeit.
//
// E237 (Gleichlauf mit dem Paper): Die Aufzeichnung wird zu IHRER Zeit eingespielt, nicht abgefragt –
// - Kurse mit ihrem echten Zeitstempel (vorher galt ein bis zu 60 s alter Kurs als frisch → Ausführung zum Kurs vor der
//   Entscheidung, Ausstiege auf alten Kursen),
// - RugCheck-Berichte zur Zeit, zu der das Kryptowerk sie bekam (vorher: eigene Warteschlange, drei Fehlversuche sperrten),
// - Echtzeit-Ticks (strom_ticks) über kurveTick: Kurs aus dem Strom, Kaufdruck 60 s, Notausstieg, Ausstiege in Sekunden,
// - devTokens24h aus der ganzen Aufzeichnung (vorher nur das Fenster),
// - Datenende: endet die Aufzeichnung eines gehaltenen Tokens, wird zum letzten Kurs verkaufen (gezählt) statt ewig offen.
// Grenzen: nur Regel-Bots (LLM-Antworten lassen sich nicht wiederholen), der Muster-Rat ist aus (die Modelle sind auf denselben
// Daten trainiert), Kurse/Ticks nur so dicht wie aufgezeichnet – die Abdeckung steht im Ergebnis.
import type { KryptoBacktest, KryptoBacktestAbdeckung, KryptoEinstellung } from '@dorf/shared';
import { Worker } from 'node:worker_threads';
import type Database from 'better-sqlite3';
import { TestUhr } from '../uhr.js';
import { uhrzeitIn } from '../zeit.js';
import { einstellungPruefen } from './einstellung.js';
import { K } from './kurve.js';
import { KryptoFehler, Kryptowerk, kryptoDb, type KDB } from './motor.js';
import type { DexScreener, RugBericht, RugCheck, Schnappschuss } from './quellen.js';
import type { KurveStrom } from './strom.js';
import { DexWiedergabe, standAusZeile, type DexKursZeile } from './dex.js';
import { DEX_GEBUEHR_ANNAHME, poolGebuehr } from './dexstrategie.js';
import { XBuzzAufzeichnung } from './xbuzz.js';

interface KursZeile {
  mint: string;
  zeit: number;
  preis_sol: number;
  marktwert_usd: number | null;
  vol_m5: number | null;
  kaeufe_m5: number | null;
  verkaeufe_m5: number | null;
  dex: string;
  pool_sol: number | null;
  pool_token: number | null;
  aenderung_m5: number | null;
  aenderung_h1: number | null;
}

interface TokenZeile {
  mint: string;
  symbol: string;
  name: string;
  zeit: number;
  creator: string | null;
  dev_token: number | null;
  start_sol: number | null;
  start_marktwert_sol: number | null;
}

interface TickZeile {
  mint: string;
  zeit: number;
  preis: number;
  echt_sol: number;
}

/** einfacher, fester Zufall (gleiches Ergebnis bei gleicher Eingabe) */
function zufallAus(saat: number) {
  let x = saat >>> 0 || 1;
  return () => {
    x ^= x << 13;
    x ^= x >>> 17;
    x ^= x << 5;
    return (x >>> 0) / 4294967296;
  };
}

/**
 * Liest eine Tabelle zeitlich vorwärts in Scheiben (SQL mit zeit > ? AND zeit <= ? ORDER BY zeit) – so liegt nie die ganze
 * Aufzeichnung im Speicher (das Kryptowerk hat 384 MB). Aufruf mit t: alle noch nicht gelieferten Zeilen mit zeit ≤ t.
 */
function leser<T extends { zeit: number }>(st: Database.Statement, ab: number, ende: number, scheibeMs: number) {
  let geladenBis = ab;
  let puffer: T[] = [];
  let i = 0;
  return (t: number): T[] => {
    const r: T[] = [];
    for (;;) {
      while (i < puffer.length && puffer[i]!.zeit <= t) r.push(puffer[i++]!);
      if (i < puffer.length || geladenBis >= ende || geladenBis >= t) return r;
      const bis = Math.min(ende, geladenBis + scheibeMs);
      puffer = st.all(geladenBis, bis) as T[];
      i = 0;
      geladenBis = bis;
    }
  };
}

/** Median einer Stichprobe */
function median(l: number[]) {
  if (!l.length) return null;
  const s = [...l].sort((a, b) => a - b);
  return s[Math.floor(s.length / 2)]!;
}

/** ab so langer Stille (kein Kurs, kein Tick) prüft der Backtest, ob die Aufzeichnung eines gehaltenen Tokens zu Ende ist */
const STILLE_MS = 2 * 60_000;

/** E276: Zeitgrenze eines Backtests im Worker */
export const BACKTEST_ZEIT_MS = 20 * 60_000;

export class Backtests {
  private jobs = new Map<string, KryptoBacktest>();
  private laeuft = false;

  constructor(
    private o: {
      db: KDB;
      jetzt?: () => number;
      schrittMs?: number;
      /** E276: im eigenen Thread rechnen (Kryptowerk im Container; Tests mit execArgv für tsx) */
      worker?: { datei: string | URL; dbPfad: string; speicherMb?: number; zeitMs?: number; execArgv?: string[] };
    },
  ) {}

  liste(): KryptoBacktest[] {
    return [...this.jobs.values()].sort((a, b) => b.erstellt.localeCompare(a.erstellt)).slice(0, 10).map((j) => ({ ...j, ...(j.ergebnis ? { ergebnis: { ...j.ergebnis, trades: j.ergebnis.trades.slice(0, 50) } } : {}) }));
  }

  hole(id: string): KryptoBacktest {
    const j = this.jobs.get(id);
    if (!j) throw new KryptoFehler(404, 'Backtest nicht gefunden');
    return j;
  }

  /** Zeitraum der Aufzeichnungen (E276: Markt dex aus dex_kurse) */
  bereich(markt: 'pumpfun' | 'dex' = 'pumpfun'): { von: number | null; bis: number | null } {
    const r = this.o.db.prepare(`SELECT MIN(zeit) AS von, MAX(zeit) AS bis FROM ${markt === 'dex' ? 'dex_kurse' : 'kurse'}`).get() as { von: number | null; bis: number | null };
    return r;
  }

  /** E252: lernenFuer = Bot-ID – der Lernstand des Lern-Bots aus dem Backtest wird danach in diesen Bot übernommen (Vortraining) */
  starten(roh: unknown, o: { von?: number; bis?: number; lernenFuer?: string } = {}): KryptoBacktest {
    const e = einstellungPruefen(roh);
    if (e.art === 'rl') throw new KryptoFehler(400, 'RL-Bots testet der Zeitraffer im Training.');
    const dex = e.markt === 'dex';
    // E278: Turnier-Bots entscheiden im Backtest nach der Regel-Rangfolge (Platz 1 des Briefs) – das steht im Ergebnis
    if (!(dex && e.art === 'turnier') && e.art !== 'regeln' && e.art !== 'bandit') throw new KryptoFehler(400, 'Backtests gehen nur mit Regel- und Lern-Bots – die Antworten eines LLM lassen sich nicht wiederholen. Prompt-Bots testest du im Paper Trading.');
    if (o.lernenFuer && e.art !== 'bandit') throw new KryptoFehler(400, 'Vortrainieren geht nur mit Lern-Bots (art „bandit“).');
    if (o.lernenFuer) {
      const ziel = this.o.db.prepare('SELECT einstellung_json FROM bots WHERE id = ?').get(o.lernenFuer) as { einstellung_json: string } | undefined;
      if (!ziel) throw new KryptoFehler(404, 'Bot nicht gefunden');
      const ze = JSON.parse(ziel.einstellung_json) as KryptoEinstellung;
      const namen = (x: KryptoEinstellung) => (x.bandit?.arme ?? []).map((a) => a.name).join('|');
      if (ze.art !== 'bandit' || namen(ze) !== namen(e)) throw new KryptoFehler(400, 'Vortrainieren nur mit denselben Varianten wie der Ziel-Bot.');
    }
    if (this.laeuft) throw new KryptoFehler(409, 'Es läuft schon ein Backtest – bitte warten.');
    const b = this.bereich(dex ? 'dex' : 'pumpfun');
    if (!b.von || !b.bis) throw new KryptoFehler(409, dex ? 'Noch keine dex-Aufzeichnungen – der Markt dex zeichnet auf, sobald ein dex-Bot läuft.' : 'Noch keine Aufzeichnungen – das Kryptowerk zeichnet auf, sobald ein Bot läuft.');
    const von = Math.max(o.von ?? b.von, b.von);
    const bis = Math.min(o.bis ?? b.bis, b.bis);
    if (bis - von < 10 * 60_000) throw new KryptoFehler(409, 'Zu wenig aufgezeichnet (mindestens 10 Minuten).');
    const id = crypto.randomUUID();
    const job: KryptoBacktest = { id, status: 'laeuft', fortschritt: 0, von: new Date(von).toISOString(), bis: new Date(bis).toISOString(), name: e.name, erstellt: new Date(this.o.jetzt?.() ?? Date.now()).toISOString() };
    this.jobs.set(id, job);
    this.laeuft = true;
    void this.lauf(job, e, von, bis, o.lernenFuer)
      .catch((err) => Object.assign(job, { status: 'fehler', fehler: (err as Error).message }))
      .finally(() => {
        this.laeuft = false;
      });
    return job;
  }

  /** für Tests: wartet, bis der Job fertig ist */
  async fertig(id: string) {
    while (this.hole(id).status === 'laeuft') await new Promise((r) => setImmediate(r));
    return this.hole(id);
  }
  private async lauf(job: KryptoBacktest, e: KryptoEinstellung, von: number, bis: number, lernenFuer?: string) {
    const r = this.o.worker ? await this.imWorker(job, e, von, bis) : await backtestRechnen(this.o.db, e, von, bis, { schrittMs: this.o.schrittMs, fortschritt: (p, d) => {
      job.fortschritt = p;
      if (d) job.daten = d;
    } });
    job.daten = r.daten;
    job.ergebnis = r.ergebnis;
    // E252: Vortraining – Lernstand in den echten Bot übernehmen (ersetzt seinen bisherigen); schreibt nur der Hauptprozess
    if (lernenFuer && e.art === 'bandit' && r.bandit) {
      const zeilen = r.bandit;
      this.o.db.transaction(() => {
        this.o.db.prepare('DELETE FROM bandit_arme WHERE bot_id = ?').run(lernenFuer);
        const ein = this.o.db.prepare('INSERT INTO bandit_arme (bot_id, arm, n, summe, summe_q, ziehungen, letzte) VALUES (?, ?, ?, ?, ?, 0, NULL)');
        for (const z of zeilen) ein.run(lernenFuer, z.arm, z.n, z.summe, z.summe_q);
      })();
      job.ergebnis.hinweise = [...(job.ergebnis.hinweise ?? []), `Lernstand (${zeilen.reduce((x, z) => x + z.n, 0)} Trades) in den Bot übernommen – er startet mit diesem Vorwissen.`];
    }
    job.fortschritt = 100;
    job.status = 'fertig';
  }

  /**
   * E276: Rechnung in einem eigenen Thread (worker_threads) mit eigenem Speicherdeckel – Kryptowerk-API und Paper-Handel
   * laufen weiter, auch wenn ein 72-h-Backtest Millionen Kurse liest. Stirbt der Worker (Speicher, Fehler, Zeitgrenze),
   * endet nur der Backtest mit „fehler“.
   */
  private imWorker(job: KryptoBacktest, e: KryptoEinstellung, von: number, bis: number): Promise<BacktestRechnung> {
    const w = this.o.worker!;
    return new Promise((fertig, fehler) => {
      const worker = new Worker(w.datei, {
        workerData: { dbPfad: w.dbPfad, e, von, bis, schrittMs: this.o.schrittMs },
        resourceLimits: { maxOldGenerationSizeMb: w.speicherMb ?? 384 },
        execArgv: w.execArgv,
      });
      let erledigt = false;
      const ende = (f: () => void) => {
        if (erledigt) return;
        erledigt = true;
        clearTimeout(uhr);
        f();
      };
      const uhr = setTimeout(() => {
        void worker.terminate();
        ende(() => fehler(new Error(`Backtest nach ${Math.round((w.zeitMs ?? BACKTEST_ZEIT_MS) / 60_000)} min abgebrochen – kürzeren Zeitraum wählen.`)));
      }, w.zeitMs ?? BACKTEST_ZEIT_MS);
      uhr.unref?.();
      worker.on('message', (m: { art: 'fortschritt'; prozent: number; daten?: KryptoBacktest['daten'] } | { art: 'fertig'; r: BacktestRechnung } | { art: 'fehler'; meldung: string }) => {
        if (m.art === 'fortschritt') {
          job.fortschritt = m.prozent;
          if (m.daten) job.daten = m.daten;
        } else if (m.art === 'fertig') ende(() => fertig(m.r));
        else ende(() => fehler(new Error(m.meldung)));
      });
      worker.on('error', (err: Error) => {
        const speicher = /ERR_WORKER_OUT_OF_MEMORY|heap|memory/i.test(`${(err as NodeJS.ErrnoException).code ?? ''} ${err.message}`);
        ende(() => fehler(new Error(speicher ? `Backtest brauchte mehr als ${w.speicherMb ?? 384} MB – kürzeren Zeitraum wählen.` : `Backtest abgestürzt: ${err.message}`)));
      });
      worker.on('exit', (code) => ende(() => fehler(new Error(`Backtest-Worker beendet (Code ${code}).`))));
    });
  }
}

/** Ergebnis einer Rechnung (im Worker oder im selben Prozess) */
export interface BacktestRechnung {
  daten: KryptoBacktest['daten'];
  ergebnis: NonNullable<KryptoBacktest['ergebnis']>;
  /** E252: Lernstand des Lern-Bots (übernimmt der Hauptprozess, wenn vortrainiert wird) */
  bandit?: { arm: string; n: number; summe: number; summe_q: number }[];
}

/**
 * E276: die eigentliche Rechnung – liest NUR aus q (im Worker: eigene, schreibgeschützte Verbindung). Meldet den Fortschritt
 * über fortschritt(); gibt spätestens alle ~25 ms Rechenzeit ab (nur wichtig, wenn sie im selben Prozess läuft).
 */
export async function backtestRechnen(
  q: Database.Database,
  e: KryptoEinstellung,
  von: number,
  bis: number,
  o: { schrittMs?: number; fortschritt?: (prozent: number, daten?: KryptoBacktest['daten']) => void } = {},
): Promise<BacktestRechnung> {
  if (e.markt === 'dex') return dexBacktestRechnen(q, e, von, bis, o);
  const job: { daten?: KryptoBacktest['daten']; fortschritt: number } = { fortschritt: 0 };
  // spätestens alle ~25 ms Rechenzeit an das Kryptowerk zurückgeben (Takt, HTTP-Anfragen des Dorfs, Echtzeit-Kurse)
  let letzteAbgabe = Date.now();
  const abgeben = async () => {
    await new Promise((r) => setImmediate(r));
    letzteAbgabe = Date.now();
  };
  const vorlauf = e.filter.maxAlterSek * 1000;
  const ab = von - vorlauf;
  const zaehle = (sql: string, ...p: number[]) => (q.prepare(sql).get(...p) as { n: number }).n;
  job.daten = {
    tokens: zaehle('SELECT COUNT(*) AS n FROM tokens WHERE erstellt BETWEEN ? AND ?', von, bis),
    kurse: zaehle('SELECT COUNT(*) AS n FROM kurse WHERE zeit BETWEEN ? AND ?', von, bis),
    rug: zaehle('SELECT COUNT(*) AS n FROM rug_verlauf WHERE zeit BETWEEN ? AND ?', von, bis),
  };
  o.fortschritt?.(0, job.daten);
  await abgeben();

  // Aufzeichnung zeitlich vorwärts (Tokens in Stunden-Scheiben – tokens hat keinen Zeit-Index; Kurse/Ticks in 2-min-Scheiben)
  const tokensBis = leser<TokenZeile>(q.prepare('SELECT mint, symbol, name, erstellt AS zeit, creator, dev_token, start_sol, start_marktwert_sol FROM tokens WHERE erstellt > ? AND erstellt <= ? ORDER BY erstellt'), ab - 1, bis, 3_600_000);
  const kurseBis = leser<KursZeile>(q.prepare('SELECT mint, zeit, preis_sol, marktwert_usd, vol_m5, kaeufe_m5, verkaeufe_m5, dex, pool_sol, pool_token, aenderung_m5, aenderung_h1 FROM kurse WHERE zeit > ? AND zeit <= ? ORDER BY zeit'), ab - 1, bis, 120_000);
  const ticksBis = leser<TickZeile>(q.prepare('SELECT mint, zeit, preis, echt_sol FROM strom_ticks WHERE zeit > ? AND zeit <= ? ORDER BY zeit'), ab - 1, bis, 120_000);
  const rugs = (q.prepare('SELECT mint, zeit, json FROM rug_verlauf WHERE zeit BETWEEN ? AND ? ORDER BY zeit').all(ab, bis) as { mint: string; zeit: number; json: string }[]).map((r) => ({ mint: r.mint, zeit: r.zeit, bericht: JSON.parse(r.json) as RugBericht }));
  let ri = 0;
  const rugOffen = new Map<string, RugBericht>();
  await abgeben();

  const uhr = new TestUhr(ab);
  // Kurse seit dem letzten Abruf (neuester je Token) – das Werk bekommt sie beim nächsten kurseHolen mit IHREM Zeitstempel
  let neueKurse = new Map<string, Schnappschuss>();
  const dex = {
    async paare() {
      const s = [...neueKurse.values()];
      neueKurse = new Map();
      return { schnappschuesse: s, solUsd: null };
    },
  } as unknown as DexScreener;
  // RugCheck-Berichte kommen nicht über die Warteschlange, sondern zu ihrer Zeit (rugSetzen)
  const rug = {
    bereit: () => false,
    async bericht() {
      throw new Error('Backtest: Berichte kommen aus der Aufzeichnung');
    },
  } as unknown as RugCheck;
  const strom = { setzen() {}, stop() {} } as unknown as KurveStrom;
  const wdb = kryptoDb(':memory:');
  // Muster-Rat aus: kein MusterDienst (die Modelle sind auf denselben Aufzeichnungen trainiert – das wäre geschönt)
  const werk = new Kryptowerk({ db: wdb, uhr, dex, rug, strom, zufall: zufallAus(von), datenDb: q, aufzeichnen: false });
  const bot = werk.anlegen(e);
  // Abdeckung
  const imZeitraum = new Set<string>();
  const mitKurs = new Set<string>();
  const mitRug = new Set<string>();
  const mitStrom = new Set<string>();
  const letzteDaten = new Map<string, number>();
  const abstaende: number[] = [];
  let stichprobe = 0;
  let kurseGesamt = 0;
  let kurseOhneM5 = 0;
  const ende = new Map<string, number>();
  const endeVon = (mint: string) => {
    let z = ende.get(mint);
    if (z == null) {
      const k = (q.prepare('SELECT MAX(zeit) AS z FROM kurse WHERE mint = ? AND zeit <= ?').get(mint, bis) as { z: number | null }).z ?? 0;
      const t = (q.prepare('SELECT MAX(zeit) AS z FROM strom_ticks WHERE mint = ? AND zeit <= ?').get(mint, bis) as { z: number | null }).z ?? 0;
      z = Math.max(k, t);
      ende.set(mint, z);
    }
    return z;
  };
  let datenende = 0;
  const offenSt = wdb.prepare('SELECT DISTINCT mint FROM positionen WHERE offen = 1');

  const schritt = o.schrittMs ?? 2000;
  // im Takt des Kryptowerks bleiben: Kurse tragen die Zeit des Takts, in dem sie geholt wurden
  const erster = (q.prepare('SELECT MIN(zeit) AS z FROM kurse WHERE zeit >= ?').get(von) as { z: number | null }).z ?? von;
  const start = von + (((erster - von) % schritt) + schritt) % schritt;
  let n = 0;
  for (let t = start; t <= bis; t += schritt) {
    // 1. neue Tokens (PumpPortal)
    for (const x of tokensBis(t)) {
      werk.neuerToken({ mint: x.mint, txType: 'create', name: x.name, symbol: x.symbol, initialBuy: x.dev_token ?? undefined, traderPublicKey: x.creator ?? undefined, solAmount: x.start_sol ?? undefined, marketCapSol: x.start_marktwert_sol ?? undefined } as never, x.zeit);
      imZeitraum.add(x.mint);
    }
    // 2. Echtzeit-Ticks zu ihrer Zeit (Uhr läuft mit – Ausstiege gehaltener Tokens passieren in kurveTick)
    for (const k of ticksBis(t)) {
      if (k.zeit > uhr.jetzt()) uhr.vor(k.zeit - uhr.jetzt());
      const vSol = Math.sqrt(K * k.preis);
      werk.kurveTick(k.mint, { preisSol: k.preis, vSol, vToken: K / vSol, echtSol: k.echt_sol, komplett: false }, k.zeit);
      mitStrom.add(k.mint);
      letzteDaten.set(k.mint, Math.max(letzteDaten.get(k.mint) ?? 0, k.zeit));
    }
    uhr.vor(t - uhr.jetzt());
    // 3. RugCheck-Berichte, die das Kryptowerk bis jetzt hatte
    while (ri < rugs.length && rugs[ri]!.zeit <= t) {
      const r = rugs[ri++]!;
      rugOffen.set(r.mint, r.bericht);
      mitRug.add(r.mint);
    }
    for (const [m, r] of rugOffen) if (werk.rugSetzen(m, r)) rugOffen.delete(m);
    // 4. Kurse bis jetzt (mit ihrem Zeitstempel)
    for (const k of kurseBis(t)) {
      neueKurse.set(k.mint, { mint: k.mint, zeit: k.zeit, symbol: '', name: '', dex: k.dex, preisSol: k.preis_sol, preisUsd: null, marktwertUsd: k.marktwert_usd, volumenUsdM5: k.vol_m5 ?? 0, kaeufeM5: k.kaeufe_m5 ?? 0, verkaeufeM5: k.verkaeufe_m5 ?? 0, aenderungM5: k.aenderung_m5, aenderungH1: k.aenderung_h1, poolSol: k.pool_sol, poolToken: k.pool_token });
      mitKurs.add(k.mint);
      const vorher = letzteDaten.get(k.mint);
      if (vorher != null && k.zeit > vorher) {
        const d = (k.zeit - vorher) / 1000;
        // Stichprobe (Reservoir) der Abstände für den Median
        if (abstaende.length < 20_000) abstaende.push(d);
        else if (++stichprobe % 7 === 0) abstaende[stichprobe % 20_000] = d;
      }
      letzteDaten.set(k.mint, Math.max(vorher ?? 0, k.zeit));
      kurseGesamt++;
      if (k.aenderung_m5 == null) kurseOhneM5++;
    }
    // 5. derselbe Takt wie im Paper
    await werk.takt();
    // 6. Datenende: gehaltener Token ohne Kurs/Tick seit 2 min, und die Aufzeichnung hat auch später nichts mehr
    if (++n % 15 === 0) {
      for (const { mint } of offenSt.all() as { mint: string }[]) {
        const zuletzt = letzteDaten.get(mint) ?? 0;
        if (t - zuletzt <= STILLE_MS || endeVon(mint) > t) continue;
        datenende += werk.datenEnde(mint, `Datenende (Backtest): keine Kurse mehr seit ${uhrzeitIn(zuletzt)}`);
      }
    }
    if (n % 20 === 0 && Date.now() - letzteAbgabe > 25) {
      o.fortschritt?.(Math.round(((t - von) / (bis - von)) * 100));
      await abgeben();
    }
  }
  const b = werk.bot(bot.id);
  const p = werk.protokoll(bot.id, { anzahl: 500 });
  // alle Entscheidungen zählen (das Protokoll liefert nur die letzten 500)
  const anzahl = Object.fromEntries((wdb.prepare('SELECT aktion, COUNT(*) AS n FROM entscheidungen WHERE bot_id = ? GROUP BY aktion').all(bot.id) as { aktion: string; n: number }[]).map((x) => [x.aktion, x.n]));
  const kaufMints = (wdb.prepare("SELECT mint FROM trades WHERE bot_id = ? AND art = 'kauf'").all(bot.id) as { mint: string }[]).map((x) => x.mint);
  const verfallen = (wdb.prepare("SELECT COUNT(*) AS n FROM entscheidungen WHERE bot_id = ? AND grund LIKE 'Kauf verfallen%'").get(bot.id) as { n: number }).n;
  const nur = (s: Set<string>) => [...s].filter((m) => imZeitraum.has(m)).length;
  const musterAus = (e.regeln.musterGewicht ?? 0) > 0;
  const abdeckung: KryptoBacktestAbdeckung = {
    tokens: imZeitraum.size,
    mitKurs: nur(mitKurs),
    mitRug: nur(mitRug),
    mitStrom: nur(mitStrom),
    kursAbstandSek: median(abstaende),
    ohneAenderungProzent: kurseGesamt ? Math.round((kurseOhneM5 / kurseGesamt) * 100) : 0,
    kaeufeMitStrom: kaufMints.filter((m) => mitStrom.has(m)).length,
    datenende,
    kaeufeVerfallen: verfallen,
    musterAus,
  };
  const hinweise: string[] = [];
  if (musterAus) hinweise.push('Muster-Rat im Backtest aus – die Modelle sind auf denselben Daten trainiert (musterGewicht und Alarm wirken nur im Paper).');
  if (abdeckung.ohneAenderungProzent >= 50) hinweise.push(`${abdeckung.ohneAenderungProzent} % der Kurse ohne Kursänderung 5 min (Aufzeichnung von vor E237) – Sniper-Punkte dort zu niedrig.`);
  if (!abdeckung.mitStrom) hinweise.push('Keine Echtzeit-Ticks im Zeitraum – Ausstiege nur im Takt der Kurse, kein Notausstieg.');
  if (datenende) hinweise.push(`${datenende} Position(en) zum letzten Kurs geschlossen, weil die Aufzeichnung des Tokens endete.`);
  const ergebnis: BacktestRechnung['ergebnis'] = {
    kennzahlen: b.kennzahlen,
    kurve: b.kurve,
    trades: p.trades,
    entscheidungen: { buy: anzahl.buy ?? 0, hold: anzahl.hold ?? 0, block: anzahl.block ?? 0 },
    abdeckung,
    hinweise,
    // E252: Lernstand des Lern-Bots nach dem Backtest
    ...(e.art === 'bandit' ? { bandit: werk.werftTafel(bot.id, e).bandit } : {}),
  };
  const bandit = e.art === 'bandit' ? (wdb.prepare('SELECT arm, n, summe, summe_q FROM bandit_arme WHERE bot_id = ?').all(bot.id) as { arm: string; n: number; summe: number; summe_q: number }[]) : undefined;
  werk.beenden();
  wdb.close();
  return { daten: job.daten, ergebnis, bandit };
}

/**
 * E276: Backtest im Markt dex – dex_kurse (Minuten-Stände aus DexScreener) werden zu ihrer Zeit eingespielt, das Kryptowerk
 * läuft mit DexWiedergabe statt DexMarkt (dieselben Filter, Rangfolgen, Ausstiege, Gebühren). X-Buzz nur, wo er damals
 * abgefragt wurde (dex_buzz); Turnier-Bots entscheiden nach der Regel (kein LLM).
 */
async function dexBacktestRechnen(
  q: Database.Database,
  e: KryptoEinstellung,
  von: number,
  bis: number,
  o: { schrittMs?: number; fortschritt?: (prozent: number, daten?: KryptoBacktest['daten']) => void } = {},
): Promise<BacktestRechnung> {
  let letzteAbgabe = Date.now();
  const abgeben = async () => {
    await new Promise((r) => setImmediate(r));
    letzteAbgabe = Date.now();
  };
  // Vorlauf 60 min: Historie (60-min-Hoch, minHistorieMinuten) gibt es auch am Anfang des Zeitraums
  const ab = von - 60 * 60_000;
  const zaehle = (sql: string, ...p: number[]) => (q.prepare(sql).get(...p) as { n: number }).n;
  const daten = {
    tokens: zaehle('SELECT COUNT(DISTINCT mint) AS n FROM dex_kurse WHERE zeit BETWEEN ? AND ?', von, bis),
    kurse: zaehle('SELECT COUNT(*) AS n FROM dex_kurse WHERE zeit BETWEEN ? AND ?', von, bis),
    rug: 0,
  };
  o.fortschritt?.(0, daten);
  await abgeben();

  type TokenInfo = { symbol: string; name: string; pool: string | null; dex: string | null; labels: string | null; erstellt: number | null };
  const tokenSt = q.prepare('SELECT symbol, name, pool, dex, labels, erstellt FROM dex_tokens WHERE mint = ?');
  const tokens = new Map<string, TokenInfo | undefined>();
  const info = (m: string) => {
    if (!tokens.has(m)) tokens.set(m, tokenSt.get(m) as TokenInfo | undefined);
    return tokens.get(m);
  };
  const kurseBis = leser<DexKursZeile>(q.prepare('SELECT mint, zeit, preis_usd, sol_usd, liq_usd, mcap, fdv, vol_m5, vol_h1, chg_m5, chg_h1, kaeufe_m5, verkaeufe_m5, tx_h1, tags FROM dex_kurse WHERE zeit > ? AND zeit <= ? ORDER BY zeit'), ab - 1, bis, 30 * 60_000);
  const sicht = new DexWiedergabe();
  sicht.solSetzen((q.prepare('SELECT sol_usd AS s FROM dex_kurse WHERE zeit >= ? AND sol_usd IS NOT NULL ORDER BY zeit LIMIT 1').get(ab) as { s: number } | undefined)?.s ?? null);
  const buzz = new XBuzzAufzeichnung({ db: q as unknown as KDB, jetzt: () => uhr.jetzt() });

  const uhr = new TestUhr(ab);
  // der Pump-Teil des Werks bekommt nichts (keine Pump.fun-Tokens im Markt dex)
  const leer = { async paare() { return { schnappschuesse: [], solUsd: null }; } } as unknown as DexScreener;
  const rug = { bereit: () => false, async bericht() { throw new Error('Backtest dex: kein RugCheck'); } } as unknown as RugCheck;
  const strom = { setzen() {}, stop() {} } as unknown as KurveStrom;
  const wdb = kryptoDb(':memory:');
  const werk = new Kryptowerk({ db: wdb, uhr, dex: leer, rug, strom, zufall: zufallAus(von), datenDb: q, aufzeichnen: false, dexSicht: sicht, xbuzz: buzz, dexOhneLlm: true });
  const bot = werk.anlegen(e);
  const dexWerk = werk.dex!;

  const imZeitraum = new Set<string>();
  const letzteDaten = new Map<string, number>();
  const abstaende: number[] = [];
  const ende = new Map<string, number>();
  const endeSt = q.prepare('SELECT MAX(zeit) AS z FROM dex_kurse WHERE mint = ? AND zeit <= ?');
  const endeVon = (mint: string) => {
    let z = ende.get(mint);
    if (z == null) ende.set(mint, (z = (endeSt.get(mint, bis) as { z: number | null }).z ?? 0));
    return z;
  };
  let datenende = 0;
  let angenommen = 0;
  const offenSt = wdb.prepare('SELECT DISTINCT mint FROM positionen WHERE offen = 1');
  // Takt wie im Paper (Kurse jede Minute; Ausstiege/Einstiege prüft dexWerk im Takt des Werks)
  const schritt = Math.max(o.schrittMs ?? 60_000, 10_000);
  let n = 0;
  for (let t = ab; t <= bis; t += schritt) {
    for (const k of kurseBis(t)) {
      const s = standAusZeile(k, info(k.mint));
      sicht.einspielen(s);
      if (k.zeit >= von) imZeitraum.add(k.mint);
      const vorher = letzteDaten.get(k.mint);
      if (vorher != null && k.zeit > vorher && abstaende.length < 20_000) abstaende.push((k.zeit - vorher) / 1000);
      letzteDaten.set(k.mint, Math.max(vorher ?? 0, k.zeit));
    }
    uhr.vor(t - uhr.jetzt());
    // vor dem Zeitraum nur Historie sammeln, nicht handeln
    if (t < von) continue;
    await werk.takt();
    if (++n % 5 === 0) {
      const halten = new Set((offenSt.all() as { mint: string }[]).map((x) => x.mint));
      for (const mint of halten) {
        const zuletzt = letzteDaten.get(mint) ?? 0;
        if (t - zuletzt <= 5 * 60_000 || endeVon(mint) > t) continue;
        datenende += dexWerk.datenEnde(mint, `Datenende (Backtest): keine Kurse mehr seit ${uhrzeitIn(zuletzt)}`);
      }
      sicht.vergessen(t, halten);
    }
    if (n % 20 === 0 && Date.now() - letzteAbgabe > 25) {
      o.fortschritt?.(Math.round(((t - von) / (bis - von)) * 100));
      await abgeben();
    }
  }
  const b = werk.bot(bot.id);
  const p = werk.protokoll(bot.id, { anzahl: 500 });
  const anzahl = Object.fromEntries((wdb.prepare('SELECT aktion, COUNT(*) AS n FROM entscheidungen WHERE bot_id = ? GROUP BY aktion').all(bot.id) as { aktion: string; n: number }[]).map((x) => [x.aktion, x.n]));
  const verfallen = (wdb.prepare("SELECT COUNT(*) AS n FROM entscheidungen WHERE bot_id = ? AND grund LIKE 'Kauf verfallen%'").get(bot.id) as { n: number }).n;
  // Gebühren-Annahme: Käufe in Pools ohne belegte Gebühr
  for (const { mint } of wdb.prepare("SELECT mint FROM trades WHERE bot_id = ? AND art = 'kauf'").all(bot.id) as { mint: string }[]) {
    const t = info(mint);
    if (!poolGebuehr({ dex: t?.dex ?? '?', labels: t?.labels ? t.labels.split(',').filter(Boolean) : [], mcap: null, fdv: null, solUsd: null }).belegt) angenommen++;
  }
  const abdeckung: KryptoBacktestAbdeckung = {
    tokens: imZeitraum.size,
    mitKurs: imZeitraum.size,
    mitRug: 0,
    mitStrom: 0,
    kursAbstandSek: median(abstaende),
    ohneAenderungProzent: 0,
    kaeufeMitStrom: 0,
    datenende,
    kaeufeVerfallen: verfallen,
    musterAus: false,
  };
  const hinweise: string[] = ['Markt dex: Minuten-Stände aus DexScreener – Ausstiege nur im Minutentakt, kein RugCheck.'];
  if (e.art === 'turnier') hinweise.push('Turnier-Bot: im Backtest entscheidet die Regel-Rangfolge (Platz 1 des Briefs) statt des LLM.');
  if (buzz.fehlend) hinweise.push(`X-Buzz ${buzz.fehlend}× nicht aufgezeichnet (${buzz.treffer}× vorhanden) – dort blieb der Bot in Cash.`);
  if (e.simulation.gebuehrModell !== 'flat' && angenommen) hinweise.push(`${angenommen} Kauf/Käufe in Pools ohne belegte Gebühr – mit der Annahme ${DEX_GEBUEHR_ANNAHME} % je Swap gerechnet.`);
  if (datenende) hinweise.push(`${datenende} Position(en) zum letzten Kurs geschlossen, weil die Aufzeichnung des Tokens endete.`);
  if (!daten.kurse) hinweise.push('Keine dex-Kurse im Zeitraum.');
  const ergebnis: BacktestRechnung['ergebnis'] = {
    kennzahlen: b.kennzahlen,
    kurve: b.kurve,
    trades: p.trades,
    entscheidungen: { buy: anzahl.buy ?? 0, hold: anzahl.hold ?? 0, block: anzahl.block ?? 0 },
    abdeckung,
    hinweise,
    // E290: Pflicht-Käufe per Last Call
    ...(e.regeln.pflicht?.an ? { pflichtKaeufe: (wdb.prepare("SELECT COUNT(*) AS n FROM entscheidungen WHERE bot_id = ? AND aktion = 'buy' AND grund LIKE 'last call%'").get(bot.id) as { n: number }).n } : {}),
  };
  werk.beenden();
  wdb.close();
  return { daten, ergebnis };
}
