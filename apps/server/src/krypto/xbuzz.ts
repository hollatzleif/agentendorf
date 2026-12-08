// E277: X-Buzz – wie oft ein Token in den letzten Minuten auf X erwähnt wurde (X-API v2 „Counts: Recent“).
// GET https://api.x.com/2/tweets/counts/recent?query=…&granularity=minute&start_time=… (Bearer-Token der App, Pay-per-use:
// jede Anfrage kostet – darum Zwischenspeicher 10 min je Token und ein harter Tagesdeckel). Antwort: {data:[{start,end,tweet_count}],
// meta:{total_tweet_count}}. Ohne Schlüssel oder nach dem Deckel: null = unbekannt → Bots, die Buzz brauchen, bleiben in Cash.
import { z } from 'zod';
import { tagIn } from '../zeit.js';
import type { DexBuzzQuelle } from './dexwerk.js';
import type { KDB } from './motor.js';

const Antwort = z.object({ meta: z.object({ total_tweet_count: z.number().int().min(0) }).passthrough() }).passthrough();

/** Standardpreis je Abfrage (US-Dollar) – nur für den Deckel; einstellbar über KRYPTO_X_PREIS_USD */
export const X_PREIS_USD = 0.005;
const CACHE_MS = 10 * 60_000;

/** Suchanfrage: Mint-Adresse oder Cashtag des Symbols, ohne Reposts (nur sichere Zeichen) */
export function xAnfrage(mint: string, symbol: string, mitCashtag = true) {
  const m = mint.replace(/[^1-9A-HJ-NP-Za-km-z]/g, '').slice(0, 60);
  const sym = symbol.replace(/[^A-Za-z0-9_]/g, '').slice(0, 15);
  return mitCashtag && sym && /[A-Za-z]/.test(sym) ? `(${m} OR $${sym}) -is:retweet` : `${m} -is:retweet`;
}

export class XBuzz implements DexBuzzQuelle {
  private cache = new Map<string, { zeit: number; posts: number | null }>();
  private ohneCashtag = false;
  fehler: string | null = null;

  constructor(
    private o: {
      db: KDB;
      jetzt: () => number;
      token?: string;
      holen?: typeof fetch;
      tagesUsd?: number;
      preisUsd?: number;
      log?: (t: string) => void;
    },
  ) {}

  get eingerichtet() {
    return !!this.o.token;
  }

  private zaehler(): { tag: string; n: number } {
    const tag = tagIn(this.o.jetzt());
    const w = (this.o.db.prepare("SELECT wert FROM stand WHERE schluessel = 'xbuzz_tag'").get() as { wert: string } | undefined)?.wert;
    const [t, n] = (w ?? '').split(':');
    return t === tag ? { tag, n: Number(n) || 0 } : { tag, n: 0 };
  }

  /** Abfragen heute, Kosten, Deckel (für Terminal/Übersicht) */
  status() {
    const z = this.zaehler();
    const preis = this.o.preisUsd ?? X_PREIS_USD;
    return { eingerichtet: this.eingerichtet, abfragenHeute: z.n, usdHeute: +(z.n * preis).toFixed(3), deckelUsd: this.o.tagesUsd ?? 1, fehler: this.fehler };
  }

  async posts(mint: string, symbol: string, minuten: number): Promise<number | null> {
    const jetzt = this.o.jetzt();
    const k = `${mint}:${minuten}`;
    const c = this.cache.get(k);
    if (c && jetzt - c.zeit < CACHE_MS) return c.posts;
    if (!this.o.token) return null;
    const z = this.zaehler();
    const preis = this.o.preisUsd ?? X_PREIS_USD;
    if ((z.n + 1) * preis > (this.o.tagesUsd ?? 1) + 1e-9) {
      this.fehler = `Tagesdeckel ${(this.o.tagesUsd ?? 1).toFixed(2)} $ erreicht`;
      return null;
    }
    this.o.db.prepare("INSERT OR REPLACE INTO stand (schluessel, wert) VALUES ('xbuzz_tag', ?)").run(`${z.tag}:${z.n + 1}`);
    // X verlangt start_time ≥ 7 Tage zurück und end_time ≥ 10 s vor der Anfrage
    const start = new Date(jetzt - minuten * 60_000).toISOString();
    const ende = new Date(jetzt - 15_000).toISOString();
    const url = (q: string) => `https://api.x.com/2/tweets/counts/recent?${new URLSearchParams({ query: q, granularity: 'minute', start_time: start, end_time: ende })}`;
    let posts: number | null = null;
    try {
      let r = await (this.o.holen ?? fetch)(url(xAnfrage(mint, symbol, !this.ohneCashtag)), { headers: { authorization: `Bearer ${this.o.token}` }, signal: AbortSignal.timeout(8000) });
      // Cashtag-Operator nicht freigeschaltet → nur noch nach der Adresse suchen (eine zweite Anfrage, zählt mit)
      if (r.status === 400 && !this.ohneCashtag) {
        this.ohneCashtag = true;
        this.o.log?.('X-Buzz: Cashtag-Suche abgelehnt – suche nur noch nach der Mint-Adresse');
        this.o.db.prepare("INSERT OR REPLACE INTO stand (schluessel, wert) VALUES ('xbuzz_tag', ?)").run(`${z.tag}:${z.n + 2}`);
        r = await (this.o.holen ?? fetch)(url(xAnfrage(mint, symbol, false)), { headers: { authorization: `Bearer ${this.o.token}` }, signal: AbortSignal.timeout(8000) });
      }
      if (!r.ok) throw new Error(`X antwortet mit ${r.status}`);
      posts = Antwort.parse(await r.json()).meta.total_tweet_count;
      this.fehler = null;
      this.o.db.prepare('INSERT OR REPLACE INTO dex_buzz (mint, zeit, minuten, posts) VALUES (?, ?, ?, ?)').run(mint, jetzt, minuten, posts);
    } catch (e) {
      this.fehler = (e as Error).message.slice(0, 200);
    }
    this.cache.set(k, { zeit: jetzt, posts });
    if (this.cache.size > 2000) for (const [key, v] of this.cache) if (jetzt - v.zeit >= CACHE_MS) this.cache.delete(key);
    return posts;
  }
}

/** Backtest: X-Buzz nur, wenn er damals abgefragt wurde (≤ 10 min alt, gleicher Zeitraum) */
export class XBuzzAufzeichnung implements DexBuzzQuelle {
  treffer = 0;
  fehlend = 0;
  constructor(private o: { db: KDB; jetzt: () => number }) {}
  async posts(mint: string, _symbol: string, minuten: number) {
    const jetzt = this.o.jetzt();
    const z = this.o.db.prepare('SELECT posts FROM dex_buzz WHERE mint = ? AND minuten = ? AND zeit <= ? AND zeit >= ? ORDER BY zeit DESC LIMIT 1').get(mint, minuten, jetzt, jetzt - CACHE_MS) as { posts: number } | undefined;
    if (z) this.treffer++;
    else this.fehlend++;
    return z?.posts ?? null;
  }
}
