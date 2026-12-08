// E276: Zweiter Markt „dex“ – Solana-Pools (PumpSwap, Raydium, Meteora, Orca) wie im Turnier „Grok Arena“ und seinem Starter-Kit.
// Quellen (geprüft am 08.12.2026 gegen die echten Schnittstellen, ohne Schlüssel):
//  • DexScreener GET /token-profiles/latest/v1, /token-boosts/latest/v1, /token-boosts/top/v1 (je 60/min laut Doku):
//    [{chainId, tokenAddress, …}];  GET /latest/dex/search?q=<Begriff> (300/min): {pairs: [Paar]};
//    GET /tokens/v1/solana/{≤ 30 Adressen} (300/min): [Paar] mit priceUsd, priceNative, liquidity.usd, marketCap, fdv,
//    volume.{m5,h1,h24}, priceChange.{m5,h1}, txns.{m5,h1}.{buys,sells}, pairCreatedAt (ms), dexId, labels, pairAddress
//  • GeckoTerminal GET /api/v2/networks/solana/trending_pools|new_pools (Header Accept: application/json;version=20230203,
//    öffentlich ≈ 30/min): {data: [{relationships.base_token.data.id = "solana_<mint>", relationships.dex.data.id}]}
// Abgefragt wird nur, solange ein dex-Bot läuft oder eine dex-Position offen ist. Aufgezeichnet wird jede Minute je beobachtetem
// Token (dex_kurse, 5 Tage) – daraus rechnet der Backtest mit DERSELBEN Maschine (dexwerk.ts).
import { z } from 'zod';
import type { KDB } from './motor.js';

/** ein Kurs eines Tokens (bestes Solana-Paar) – was Filter, Sortierung, Ausstiege und der Brief brauchen */
export interface DexStand {
  mint: string;
  zeit: number;
  symbol: string;
  name: string;
  dex: string;
  /** DexScreener-Labels des Pools (z. B. CLMM, CPMM, DLMM, DYN, wp) – bestimmen die Gebühr mit */
  labels: string[];
  pool: string;
  preisUsd: number;
  /** US-Dollar je SOL zu diesem Zeitpunkt (aus einem SOL-Paar derselben Antwort) */
  solUsd: number | null;
  liqUsd: number;
  mcap: number | null;
  fdv: number | null;
  volM5: number;
  volH1: number;
  chgM5: number | null;
  chgH1: number | null;
  kaeufeM5: number;
  verkaeufeM5: number;
  txH1: number | null;
  /** Pool angelegt (ms) – das „Alter“ im Starter-Kit */
  erstellt: number | null;
  /** Merkmale aus der Entdeckung: boost_top, boost_latest, profile, gt_trending, gt_new, search */
  tags: string[];
}

/** was die Maschine vom Markt liest – live (DexMarkt) und im Backtest (Wiedergabe) */
export interface DexSicht {
  solUsd(): number | null;
  stand(mint: string): DexStand | null;
  /** alle Tokens mit frischem Kurs (≤ 3 min) */
  kandidaten(jetzt: number): DexStand[];
  /** beobachtete Minuten und Abstand zum Hoch der letzten 60 min (%, ≤ 0) */
  historie(mint: string, jetzt: number): { spanneMin: number; abHochProzent: number | null };
}

/** erlaubte DEX (DexScreener dexId) – Pump.fun-Kurve gehört zum Markt pumpfun */
export const DEX_ERLAUBT = new Set(['pumpswap', 'raydium', 'meteora', 'orca']);
const SOL_MINT = 'So11111111111111111111111111111111111111112';
const STABIL = new Set([SOL_MINT, 'EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v', 'Es9vMFrzaCERmJfrF4H2FYD4KCoNkY11McCe8BenwNYB']);

const Zahl = z.coerce.number().finite().optional().catch(undefined);
const Text = z.string().optional().catch(undefined);
const Paar = z
  .object({
    chainId: z.string(),
    dexId: z.string(),
    pairAddress: z.string().max(80).catch(''),
    labels: z.array(z.string()).optional().catch(undefined),
    baseToken: z.object({ address: z.string().max(80), name: z.string().catch(''), symbol: z.string().catch('') }).passthrough(),
    quoteToken: z.object({ address: z.string().max(80) }).passthrough(),
    priceNative: Zahl,
    priceUsd: Zahl,
    txns: z.object({ m5: z.object({ buys: Zahl, sells: Zahl }).passthrough().optional().catch(undefined), h1: z.object({ buys: Zahl, sells: Zahl }).passthrough().optional().catch(undefined) }).passthrough().optional().catch(undefined),
    volume: z.object({ m5: Zahl, h1: Zahl, h24: Zahl }).passthrough().optional().catch(undefined),
    priceChange: z.object({ m5: Zahl, h1: Zahl }).passthrough().optional().catch(undefined),
    liquidity: z.object({ usd: Zahl }).passthrough().optional().catch(undefined),
    fdv: Zahl,
    marketCap: Zahl,
    pairCreatedAt: Zahl,
  })
  .passthrough();
type PaarT = z.infer<typeof Paar>;

/** bestes Solana-Paar je Token (erlaubter DEX, Gegenwert SOL/USDC/USDT, größte Liquidität) → DexStand */
export function staendeAusPaaren(roh: unknown[], zeit: number): { staende: DexStand[]; solUsd: number | null } {
  const beste = new Map<string, PaarT>();
  let solUsd: number | null = null;
  for (const r of roh) {
    const p = Paar.safeParse(r);
    if (!p.success || p.data.chainId !== 'solana') continue;
    const d = p.data;
    if (d.quoteToken.address === SOL_MINT && d.priceUsd && d.priceNative) solUsd = d.priceUsd / d.priceNative;
    if (!DEX_ERLAUBT.has(d.dexId) || !STABIL.has(d.quoteToken.address) || !(d.priceUsd! > 0)) continue;
    const alt = beste.get(d.baseToken.address);
    if (!alt || (d.liquidity?.usd ?? 0) > (alt.liquidity?.usd ?? 0)) beste.set(d.baseToken.address, d);
  }
  const staende: DexStand[] = [];
  for (const [mint, d] of beste) {
    const h1k = d.txns?.h1?.buys;
    const h1v = d.txns?.h1?.sells;
    staende.push({
      mint,
      zeit,
      symbol: d.baseToken.symbol.slice(0, 20) || '?',
      name: d.baseToken.name.slice(0, 60),
      dex: d.dexId,
      labels: (d.labels ?? []).slice(0, 4).map((x) => x.slice(0, 12)),
      pool: d.pairAddress,
      preisUsd: d.priceUsd!,
      solUsd,
      liqUsd: d.liquidity?.usd ?? 0,
      mcap: d.marketCap ?? null,
      fdv: d.fdv ?? null,
      volM5: d.volume?.m5 ?? 0,
      volH1: d.volume?.h1 ?? 0,
      chgM5: d.priceChange?.m5 ?? null,
      chgH1: d.priceChange?.h1 ?? null,
      kaeufeM5: d.txns?.m5?.buys ?? 0,
      verkaeufeM5: d.txns?.m5?.sells ?? 0,
      txH1: h1k != null && h1v != null ? h1k + h1v : null,
      erstellt: d.pairCreatedAt ?? null,
      tags: [],
    });
  }
  for (const s of staende) s.solUsd = solUsd;
  return { staende, solUsd };
}

const Liste = z.array(z.object({ chainId: Text, tokenAddress: Text }).passthrough()).catch([]);
const Suche = z.object({ pairs: z.array(z.unknown()).nullable().catch([]) }).passthrough().catch({ pairs: [] });
const Gecko = z
  .object({ data: z.array(z.object({ relationships: z.object({ base_token: z.object({ data: z.object({ id: z.string() }).passthrough() }).passthrough() }).passthrough() }).passthrough()).catch([]) })
  .passthrough()
  .catch({ data: [] });

const SUCHBEGRIFFE = ['meme', 'pump', 'ai', 'dog', 'cat', 'pepe', 'frog', 'moon'];

/** Zugriff auf DexScreener und GeckoTerminal mit eigenen Minutengrenzen */
export class DexApi {
  private zeiten = new Map<string, number[]>();
  constructor(private o: { holen?: typeof fetch; jetzt?: () => number } = {}) {}

  private frei(topf: string, proMinute: number) {
    const jetzt = this.o.jetzt?.() ?? Date.now();
    const l = (this.zeiten.get(topf) ?? []).filter((t) => jetzt - t < 60_000);
    if (l.length >= proMinute) {
      this.zeiten.set(topf, l);
      return false;
    }
    l.push(jetzt);
    this.zeiten.set(topf, l);
    return true;
  }

  private async json(url: string, headers: Record<string, string> = {}) {
    const r = await (this.o.holen ?? fetch)(url, { signal: AbortSignal.timeout(8000), headers: { accept: 'application/json', ...headers } });
    if (!r.ok) throw new Error(`${new URL(url).host} antwortet mit ${r.status}`);
    return (await r.json()) as unknown;
  }

  /** Entdeckung: Mint → Merkmale; Fehler einzelner Quellen landen in fehler (die anderen zählen trotzdem) */
  async entdecken(runde: number): Promise<{ funde: Map<string, Set<string>>; fehler: string[] }> {
    const funde = new Map<string, Set<string>>();
    const fehler: string[] = [];
    const dazu = (mint: string | undefined, tag: string) => {
      if (!mint || mint.length < 30 || mint.length > 60) return;
      let s = funde.get(mint);
      if (!s) funde.set(mint, (s = new Set()));
      s.add(tag);
    };
    for (const [tag, pfad] of [
      ['profile', '/token-profiles/latest/v1'],
      ['boost_latest', '/token-boosts/latest/v1'],
      ['boost_top', '/token-boosts/top/v1'],
    ] as const) {
      if (!this.frei('dex-listen', 55)) break;
      try {
        for (const x of Liste.parse(await this.json(`https://api.dexscreener.com${pfad}`)).slice(0, 500)) if (x.chainId === 'solana') dazu(x.tokenAddress, tag);
      } catch (e) {
        fehler.push(`DexScreener ${tag}: ${(e as Error).message}`);
      }
    }
    // drei Suchbegriffe je Runde, rotierend (wie das Starter-Kit)
    const i0 = runde % SUCHBEGRIFFE.length;
    for (const begriff of [...SUCHBEGRIFFE, ...SUCHBEGRIFFE].slice(i0, i0 + 3)) {
      if (!this.frei('dex-paare', 250)) break;
      try {
        const s = Suche.parse(await this.json(`https://api.dexscreener.com/latest/dex/search?q=${encodeURIComponent(begriff)}`));
        for (const roh of s.pairs ?? []) {
          const p = Paar.safeParse(roh);
          if (p.success && p.data.chainId === 'solana' && DEX_ERLAUBT.has(p.data.dexId)) dazu(p.data.baseToken.address, 'search');
        }
      } catch (e) {
        fehler.push(`DexScreener Suche: ${(e as Error).message}`);
      }
    }
    for (const [tag, art] of [
      ['gt_trending', 'trending_pools'],
      ['gt_new', 'new_pools'],
    ] as const) {
      if (!this.frei('gecko', 25)) break;
      try {
        const g = Gecko.parse(await this.json(`https://api.geckoterminal.com/api/v2/networks/solana/${art}?page=1`, { accept: 'application/json;version=20230203' }));
        for (const p of g.data) {
          const id = p.relationships.base_token.data.id;
          dazu(id.startsWith('solana_') ? id.slice(7) : id, tag);
        }
      } catch (e) {
        fehler.push(`GeckoTerminal ${art}: ${(e as Error).message}`);
      }
    }
    return { funde, fehler };
  }

  /** Kurse für bis zu 30 Tokens je Anfrage */
  async kurse(mints: string[], zeit: number): Promise<{ staende: DexStand[]; solUsd: number | null }> {
    const alle: DexStand[] = [];
    let solUsd: number | null = null;
    for (let i = 0; i < mints.length; i += 30) {
      if (!this.frei('dex-paare', 250)) break;
      const roh = z.array(z.unknown()).catch([]).parse(await this.json(`https://api.dexscreener.com/tokens/v1/solana/${mints.slice(i, i + 30).join(',')}`));
      const r = staendeAusPaaren(roh, zeit);
      alle.push(...r.staende);
      solUsd = r.solUsd ?? solUsd;
    }
    return { staende: alle, solUsd };
  }
}

/** so lange gilt ein Merkmal aus der Entdeckung (Entdeckung alle 2 min) */
const TAG_GUELTIG_MS = 5 * 60_000;
/** so lange wird ein entdeckter Token weiter beobachtet (sonst gäbe es keine 60-min-Historie) */
const BEOBACHTEN_MS = 75 * 60_000;
export const DEX_MAX_BEOBACHTET = 150;
const ENTDECKEN_MS = 2 * 60_000;
const KURSE_MS = 60_000;
const DEX_KURSE_BEHALTEN = 5 * 86_400_000;

/** Kurs-Historie eines Tokens aus einer Liste [zeit, preisUsd] (aufsteigend): Spanne in min und Abstand zum 60-min-Hoch */
export function historieAus(punkte: [number, number][], jetzt: number): { spanneMin: number; abHochProzent: number | null } {
  const ab = jetzt - 60 * 60_000;
  let erster = -1;
  let hoch = 0;
  let letzter: [number, number] | null = null;
  for (const p of punkte) {
    if (p[0] < ab || p[0] > jetzt) continue;
    if (erster < 0) erster = p[0];
    hoch = Math.max(hoch, p[1]);
    letzter = p;
  }
  if (!letzter || erster < 0) return { spanneMin: 0, abHochProzent: null };
  return { spanneMin: (letzter[0] - erster) / 60_000, abHochProzent: (letzter[1] / Math.max(hoch, letzter[1]) - 1) * 100 };
}

interface Beobachtet {
  stand: DexStand | null;
  /** Merkmal → zuletzt gesehen */
  tags: Map<string, number>;
  zuerst: number;
  zuletztEntdeckt: number;
  verlauf: [number, number][];
}

/** der Markt live: entdecken (2 min), Kurse (1 min), aufzeichnen, Historie */
export class DexMarkt implements DexSicht {
  private tokens = new Map<string, Beobachtet>();
  private sol: number | null = null;
  private zuletztEntdeckt = 0;
  private zuletztKurse = 0;
  private runde = 0;
  private laeuft = false;
  private geladen = false;
  fehler: string | null = null;

  constructor(private o: { db: KDB; api: DexApi; jetzt: () => number; log?: (t: string) => void }) {}

  solUsd() {
    return this.sol;
  }

  get beobachtet() {
    return this.tokens.size;
  }

  stand(mint: string) {
    return this.tokens.get(mint)?.stand ?? null;
  }

  kandidaten(jetzt: number) {
    const r: DexStand[] = [];
    for (const t of this.tokens.values()) if (t.stand && jetzt - t.stand.zeit <= 3 * 60_000) r.push(t.stand);
    return r;
  }

  historie(mint: string, jetzt: number) {
    return historieAus(this.tokens.get(mint)?.verlauf ?? [], jetzt);
  }

  /** nach einem Neustart: Historie der letzten 75 min aus der Aufzeichnung (sonst warten alle Bots 20 min) */
  private laden() {
    this.geladen = true;
    const jetzt = this.o.jetzt();
    const zeilen = this.o.db.prepare('SELECT mint, zeit, preis_usd FROM dex_kurse WHERE zeit >= ? ORDER BY zeit').all(jetzt - BEOBACHTEN_MS) as { mint: string; zeit: number; preis_usd: number }[];
    for (const z of zeilen) {
      let t = this.tokens.get(z.mint);
      if (!t) this.tokens.set(z.mint, (t = { stand: null, tags: new Map(), zuerst: z.zeit, zuletztEntdeckt: z.zeit, verlauf: [] }));
      t.verlauf.push([z.zeit, z.preis_usd]);
      t.zuletztEntdeckt = Math.max(t.zuletztEntdeckt, z.zeit);
    }
  }

  /** ein Schritt (aus dem Takt des Kryptowerks); gehalten = Mints offener dex-Positionen (immer abgefragt) */
  async schritt(gehalten: Set<string>, aktiv: boolean) {
    if (this.laeuft || (!aktiv && !gehalten.size)) return;
    this.laeuft = true;
    try {
      if (!this.geladen) this.laden();
      const jetzt = this.o.jetzt();
      if (aktiv && jetzt - this.zuletztEntdeckt >= ENTDECKEN_MS) {
        this.zuletztEntdeckt = jetzt;
        const { funde, fehler } = await this.o.api.entdecken(this.runde++);
        this.fehler = fehler.length ? fehler.join(' · ').slice(0, 300) : null;
        for (const [mint, tags] of funde) {
          let t = this.tokens.get(mint);
          if (!t) this.tokens.set(mint, (t = { stand: null, tags: new Map(), zuerst: jetzt, zuletztEntdeckt: jetzt, verlauf: [] }));
          t.zuletztEntdeckt = jetzt;
          for (const g of tags) t.tags.set(g, jetzt);
        }
      }
      if (jetzt - this.zuletztKurse < KURSE_MS) return;
      this.zuletztKurse = jetzt;
      // vergessen: nicht gehalten und lange nicht mehr entdeckt
      for (const [m, t] of this.tokens) if (!gehalten.has(m) && jetzt - t.zuletztEntdeckt > BEOBACHTEN_MS) this.tokens.delete(m);
      const rest = [...this.tokens.entries()]
        .filter(([m]) => !gehalten.has(m))
        .sort((a, b) => b[1].zuletztEntdeckt - a[1].zuletztEntdeckt || a[1].zuerst - b[1].zuerst)
        .map(([m]) => m);
      const auswahl = [...gehalten, ...(aktiv ? rest : [])].slice(0, DEX_MAX_BEOBACHTET);
      if (!auswahl.length) return;
      let antwort: Awaited<ReturnType<DexApi['kurse']>>;
      try {
        antwort = await this.o.api.kurse(auswahl, jetzt);
      } catch (e) {
        this.fehler = `Kurse: ${(e as Error).message}`;
        return;
      }
      if (antwort.solUsd) this.sol = antwort.solUsd;
      this.uebernehmen(antwort.staende, jetzt);
      // für Tokens ohne erlaubtes Paar (nur Pump.fun-Kurve, anderer DEX): nicht mehr abfragen, bis sie neu entdeckt werden
      const mit = new Set(antwort.staende.map((s) => s.mint));
      for (const m of auswahl) if (!mit.has(m) && !gehalten.has(m)) this.tokens.delete(m);
      this.ausduennen(jetzt);
    } finally {
      this.laeuft = false;
    }
  }

  private uebernehmen(staende: DexStand[], jetzt: number) {
    const ein = this.o.db.prepare(
      'INSERT OR REPLACE INTO dex_kurse (mint, zeit, preis_usd, sol_usd, liq_usd, mcap, fdv, vol_m5, vol_h1, chg_m5, chg_h1, kaeufe_m5, verkaeufe_m5, tx_h1, tags) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)',
    );
    const tok = this.o.db.prepare(
      'INSERT INTO dex_tokens (mint, symbol, name, pool, dex, labels, erstellt, zuerst, zuletzt) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?) ON CONFLICT(mint) DO UPDATE SET symbol = excluded.symbol, name = excluded.name, pool = excluded.pool, dex = excluded.dex, labels = excluded.labels, erstellt = excluded.erstellt, zuletzt = excluded.zuletzt',
    );
    this.o.db.transaction(() => {
      for (const s of staende) {
        const t = this.tokens.get(s.mint);
        if (!t) continue;
        s.tags = [...t.tags].filter(([, z]) => jetzt - z <= TAG_GUELTIG_MS).map(([g]) => g);
        t.stand = s;
        t.verlauf.push([s.zeit, s.preisUsd]);
        if (t.verlauf.length > 120) t.verlauf.splice(0, t.verlauf.length - 120);
        ein.run(s.mint, s.zeit, s.preisUsd, s.solUsd, s.liqUsd, s.mcap, s.fdv, s.volM5, s.volH1, s.chgM5, s.chgH1, s.kaeufeM5, s.verkaeufeM5, s.txH1, s.tags.join(','));
        tok.run(s.mint, s.symbol, s.name, s.pool, s.dex, s.labels.join(','), s.erstellt, t.zuerst, s.zeit);
      }
    })();
  }

  /** alte Kurse in Portionen löschen */
  private ausduennen(jetzt: number) {
    this.o.db.prepare('DELETE FROM dex_kurse WHERE rowid IN (SELECT rowid FROM dex_kurse WHERE zeit < ? LIMIT 20000)').run(jetzt - DEX_KURSE_BEHALTEN);
  }
}

/** Kurse aus der Aufzeichnung (Backtest) – je Zeile ein DexStand */
export interface DexKursZeile {
  mint: string;
  zeit: number;
  preis_usd: number;
  sol_usd: number | null;
  liq_usd: number | null;
  mcap: number | null;
  fdv: number | null;
  vol_m5: number | null;
  vol_h1: number | null;
  chg_m5: number | null;
  chg_h1: number | null;
  kaeufe_m5: number | null;
  verkaeufe_m5: number | null;
  tx_h1: number | null;
  tags: string | null;
}

export function standAusZeile(z: DexKursZeile, t: { symbol: string; name: string; pool: string | null; dex: string | null; labels: string | null; erstellt: number | null } | undefined): DexStand {
  return {
    mint: z.mint,
    zeit: z.zeit,
    symbol: t?.symbol ?? '?',
    name: t?.name ?? '',
    dex: t?.dex ?? '?',
    labels: t?.labels ? t.labels.split(',').filter(Boolean) : [],
    pool: t?.pool ?? '',
    preisUsd: z.preis_usd,
    solUsd: z.sol_usd,
    liqUsd: z.liq_usd ?? 0,
    mcap: z.mcap,
    fdv: z.fdv,
    volM5: z.vol_m5 ?? 0,
    volH1: z.vol_h1 ?? 0,
    chgM5: z.chg_m5,
    chgH1: z.chg_h1,
    kaeufeM5: z.kaeufe_m5 ?? 0,
    verkaeufeM5: z.verkaeufe_m5 ?? 0,
    txH1: z.tx_h1,
    erstellt: t?.erstellt ?? null,
    tags: z.tags ? z.tags.split(',').filter(Boolean) : [],
  };
}

/** Backtest: Markt aus der Aufzeichnung, Zeile für Zeile zu ihrer Zeit eingespielt */
export class DexWiedergabe implements DexSicht {
  private staende = new Map<string, DexStand>();
  private verlauf = new Map<string, [number, number][]>();
  private sol: number | null = null;

  /** SOL-Kurs vor dem ersten Stand (budgetUsd beim Anlegen des Backtest-Bots) */
  solSetzen(x: number | null) {
    if (x) this.sol = x;
  }

  einspielen(s: DexStand) {
    this.staende.set(s.mint, s);
    if (s.solUsd) this.sol = s.solUsd;
    let v = this.verlauf.get(s.mint);
    if (!v) this.verlauf.set(s.mint, (v = []));
    v.push([s.zeit, s.preisUsd]);
    if (v.length > 120) v.splice(0, v.length - 120);
  }

  /** Tokens ohne Kurs seit 80 min vergessen (Speicher) */
  vergessen(jetzt: number, behalten: Set<string>) {
    for (const [m, s] of this.staende) if (!behalten.has(m) && jetzt - s.zeit > BEOBACHTEN_MS + 5 * 60_000) (this.staende.delete(m), this.verlauf.delete(m));
  }

  solUsd() {
    return this.sol;
  }
  stand(mint: string) {
    return this.staende.get(mint) ?? null;
  }
  kandidaten(jetzt: number) {
    return [...this.staende.values()].filter((s) => jetzt - s.zeit <= 3 * 60_000);
  }
  historie(mint: string, jetzt: number) {
    return historieAus(this.verlauf.get(mint) ?? [], jetzt);
  }
  get anzahl() {
    return this.staende.size;
  }
}
