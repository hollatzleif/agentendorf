import { describe, expect, it } from 'vitest';
import { kryptoDb } from '../src/krypto/motor.js';
import { XBuzz, XBuzzAufzeichnung, xAnfrage } from '../src/krypto/xbuzz.js';

/** E277: X-Buzz über die X-API „Counts: Recent“ – Zwischenspeicher, Tagesdeckel, ohne Schlüssel unbekannt. */

const T0 = Date.UTC(2026, 11, 8, 10, 0, 0);
const MINT = 'Ab1CdEfGhJkLmNoPqRsTuVwXyZ23456789abcdpump';

function aufbau(o: { token?: string; tagesUsd?: number; status?: (q: string) => number } = {}) {
  const db = kryptoDb(':memory:');
  let jetzt = T0;
  const anfragen: { url: URL; auth: string | null }[] = [];
  const holen = (async (u: string, init?: RequestInit) => {
    const url = new URL(u);
    anfragen.push({ url, auth: new Headers(init?.headers).get('authorization') });
    const st = o.status?.(url.searchParams.get('query') ?? '') ?? 200;
    if (st !== 200) return new Response('{}', { status: st });
    return new Response(JSON.stringify({ data: [{ start: 'x', end: 'y', tweet_count: 7 }], meta: { total_tweet_count: 7 } }), { status: 200 });
  }) as typeof fetch;
  const x = new XBuzz({ db, jetzt: () => jetzt, holen, token: 'token' in o ? o.token : 'geheim', tagesUsd: o.tagesUsd });
  return { db, x, anfragen, vor: (ms: number) => (jetzt += ms) };
}

describe('E277: X-Buzz', () => {
  it('fragt Counts: Recent mit Mint oder Cashtag ohne Reposts, Bearer, Zeitraum in Minuten; 10 min Zwischenspeicher; zeichnet auf', async () => {
    const a = aufbau();
    expect(await a.x.posts(MINT, 'BONK', 15)).toBe(7);
    const q = a.anfragen[0]!;
    expect(q.url.origin + q.url.pathname).toBe('https://api.x.com/2/tweets/counts/recent');
    expect(q.url.searchParams.get('query')).toBe(`(${MINT} OR $BONK) -is:retweet`);
    expect(q.url.searchParams.get('granularity')).toBe('minute');
    expect(Date.parse(q.url.searchParams.get('start_time')!)).toBe(T0 - 15 * 60_000);
    expect(Date.parse(q.url.searchParams.get('end_time')!)).toBeLessThanOrEqual(T0 - 10_000);
    expect(q.auth).toBe('Bearer geheim');
    a.vor(9 * 60_000);
    expect(await a.x.posts(MINT, 'BONK', 15)).toBe(7);
    expect(a.anfragen).toHaveLength(1);
    a.vor(2 * 60_000);
    await a.x.posts(MINT, 'BONK', 15);
    expect(a.anfragen).toHaveLength(2);
    expect((a.db.prepare('SELECT COUNT(*) AS n FROM dex_buzz').get() as { n: number }).n).toBe(2);
    expect(a.x.status()).toMatchObject({ eingerichtet: true, abfragenHeute: 2, usdHeute: 0.01 });
  });

  it('nur sichere Zeichen in der Suche; Symbol ohne Buchstaben → nur die Mint', () => {
    expect(xAnfrage(MINT, 'A") OR (x')).toBe(`(${MINT} OR $AORx) -is:retweet`);
    expect(xAnfrage(MINT, '420')).toBe(`${MINT} -is:retweet`);
  });

  it('ohne Schlüssel: null (unbekannt), keine Anfrage', async () => {
    const a = aufbau({ token: undefined });
    expect(await a.x.posts(MINT, 'BONK', 15)).toBeNull();
    expect(a.anfragen).toHaveLength(0);
    expect(a.x.status().eingerichtet).toBe(false);
  });

  it('Tagesdeckel: danach null bis zum nächsten Tag', async () => {
    const a = aufbau({ tagesUsd: 0.01 }); // 2 Abfragen à 0,005 $
    expect(await a.x.posts('M1aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa', 'A', 15)).toBe(7);
    expect(await a.x.posts('M2aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa', 'B', 15)).toBe(7);
    expect(await a.x.posts('M3aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa', 'C', 15)).toBeNull();
    expect(a.anfragen).toHaveLength(2);
    expect(a.x.status().fehler).toMatch(/Tagesdeckel/);
    a.vor(86_400_000);
    expect(await a.x.posts('M3aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa', 'C', 15)).toBe(7);
  });

  it('Cashtag abgelehnt (400) → ab dann nur noch die Mint (zählt doppelt); andere Fehler → null', async () => {
    const a = aufbau({ status: (q) => (q.includes('$') ? 400 : 200) });
    expect(await a.x.posts(MINT, 'BONK', 15)).toBe(7);
    expect(a.anfragen.map((x) => x.url.searchParams.get('query'))).toEqual([`(${MINT} OR $BONK) -is:retweet`, `${MINT} -is:retweet`]);
    expect(a.x.status().abfragenHeute).toBe(2);
    const b = aufbau({ status: () => 429 });
    expect(await b.x.posts(MINT, 'BONK', 15)).toBeNull();
    expect(b.x.status().fehler).toMatch(/429/);
  });

  it('Backtest: nur Aufgezeichnetes (≤ 10 min alt, gleicher Zeitraum) zählt', async () => {
    const a = aufbau();
    await a.x.posts(MINT, 'BONK', 15);
    let jetzt = T0 + 5 * 60_000;
    const r = new XBuzzAufzeichnung({ db: a.db, jetzt: () => jetzt });
    expect(await r.posts(MINT, 'BONK', 15)).toBe(7);
    expect(await r.posts(MINT, 'BONK', 60)).toBeNull();
    jetzt = T0 + 11 * 60_000;
    expect(await r.posts(MINT, 'BONK', 15)).toBeNull();
    jetzt = T0 - 60_000;
    expect(await r.posts(MINT, 'BONK', 15)).toBeNull(); // kein Blick in die Zukunft
    expect([r.treffer, r.fehlend]).toEqual([1, 3]);
  });
});
