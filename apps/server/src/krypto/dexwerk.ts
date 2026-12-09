// E276/E278: Maschine des Markts „dex“ – Einstiege nach Filter + Sortierung (Regel-Bot) bzw. nach dem Brief an das LLM (Turnier-Bot),
// Ausstiege nach Stil (full/split/runner) wie im Turnier, Paper-Ausführung mit „flat“ (Turnier-Regeln) oder „realistisch“.
// Gebucht wird in SOL in denselben Tabellen wie der Markt pumpfun (positionen/trades/entscheidungen) – Kennzahlen, Terminal und
// Rangliste rechnen also gleich. Entschieden wird in US-Dollar-Kursen (wie im Turnier); der SOL-Kurs kommt aus derselben Antwort.
// Dieselbe Maschine läuft im Backtest (backtest.ts) über die Aufzeichnung dex_kurse – ohne LLM (dort entscheidet die Regel).
import { KRYPTO_GRUPPE_STANDARD, KRYPTO_PFLICHT_STANDARD, type KryptoEinstellung, type KryptoEntscheidung, type KryptoGruppenEinstellung, type KryptoModul, type KryptoModulSchluessel, type KryptoPflicht, type KryptoRunden } from '@dorf/shared';
import type { Uhr } from '../uhr.js';
import type { DexSicht, DexStand } from './dex.js';
import { DEX_LEER_USD, buzzMindestens, buzzMinuten, buzzSperre, dexFilter, dexHarteSperre, dexSortieren, poolGebuehr, preisEinfluss, type DexKandidat } from './dexstrategie.js';
import { GRUNDGEBUEHR_SOL } from './kurve.js';
import type { KDB, LlmAnfrage, LlmAntwort } from './motor.js';

const MINUTE = 60_000;
/** E290: Last Call höchstens so oft je Bot (Turnier: last_call_min_gap_min 8) */
export const LAST_CALL_ABSTAND_MS = 8 * MINUTE;
/** E290: kleinster Auftrag (Turnier: min_order_usd 10) – darunter kauft der Crowd-Cap nichts mehr */
export const DEX_MIN_AUFTRAG_USD = 10;
/** E290: so viele abgeschlossene Runden zählen in die Rangliste (eine Woche bei 60 min) */
export const RUNDEN_MAX = 168;

/** E290: Runde zu einem Zeitpunkt – volle Vielfache von `minuten` ab 00:00 UTC */
export function rundeVon(zeit: number, minuten: number) {
  const ms = minuten * MINUTE;
  const beginn = Math.floor(zeit / ms) * ms;
  return { beginn, ende: beginn + ms, minute: (zeit - beginn) / MINUTE };
}

/** E290: eine Position für die Pflicht-Rechnung: Kosten in $, Öffnen/Schließen und Teilverkäufe (Zeit, Anteil der Token) */
export interface PflichtPosition {
  geoeffnet: number;
  geschlossen: number | null;
  kostenUsd: number;
  /** Teilverkäufe: Zeit und verkaufter Anteil der ursprünglichen Token (0–1) */
  verkaeufe: { zeit: number; anteil: number }[];
}

/**
 * E290: Pflicht einer Runde – qualifizierend ist ein Kauf IN der Runde mit ≥ minUsd Kosten, der ≥ minDollarMinuten gehalten wurde
 * (offene Kosten × Minuten, Teilverkäufe mindern die offenen Kosten). aufKurs = eine offene Position schafft es bis Rundenende noch.
 */
export function pflichtAuswerten(positionen: PflichtPosition[], p: Pick<KryptoPflicht, 'minUsd' | 'minDollarMinuten'>, beginn: number, ende: number, jetzt: number) {
  let erfuellt = false;
  let aufKurs = false;
  let beste = 0;
  const bis = Math.min(jetzt, ende);
  for (const x of positionen) {
    if (x.geoeffnet < beginn || x.geoeffnet >= ende || x.kostenUsd < p.minUsd) continue;
    let anteil = 1;
    let t = x.geoeffnet;
    let dm = 0;
    const stopp = Math.min(bis, x.geschlossen ?? Infinity);
    for (const v of [...x.verkaeufe].sort((a, b) => a.zeit - b.zeit)) {
      if (v.zeit >= stopp) break;
      dm += (x.kostenUsd * anteil * (Math.max(t, v.zeit) - t)) / MINUTE;
      t = Math.max(t, v.zeit);
      anteil = Math.max(0, anteil - v.anteil);
    }
    dm += (x.kostenUsd * anteil * Math.max(0, stopp - t)) / MINUTE;
    beste = Math.max(beste, dm);
    if (dm >= p.minDollarMinuten) erfuellt = true;
    else if (x.geschlossen == null && dm + (x.kostenUsd * anteil * Math.max(0, ende - bis)) / MINUTE >= p.minDollarMinuten) aufKurs = true;
  }
  return { erfuellt, aufKurs: erfuellt || aufKurs, dollarMinuten: beste };
}

/** E290: Pflicht eines Bots (für mindestHaltenBisPflicht ohne eigene Pflicht gelten die Turnier-Werte) */
export const pflichtVon = (e: KryptoEinstellung): KryptoPflicht => e.regeln.pflicht ?? KRYPTO_PFLICHT_STANDARD;
/** E290: Rundenlänge für Glocke und Rangliste */
export const rundeMinutenVon = (e: KryptoEinstellung, gruppe?: KryptoGruppenEinstellung | null) => e.regeln.pflicht?.rundeMinuten ?? gruppe?.rundeMinuten ?? 60;

/** Ausstiegs-Stand einer dex-Position (positionen.dex_json) */
export interface DexProfil {
  stil: 'full' | 'split' | 'runner';
  tpProzent: number;
  tpVerkaufProzent: number;
  slProzent: number;
  trailProzent: number;
  maxHaltMinuten: number;
  liqNotausUsd: number;
  einstiegUsd: number;
  hoechstUsd: number;
  stoppUsd: number;
  runner: boolean;
  tpErledigt: boolean;
  /** noch nicht verkaufter Einstand in US-Dollar (für den Stopp auf Einstand nach dem ersten Take-Profit) */
  basisUsd: number;
  /** Gebührensatz je Seite beim Kauf (für den Wert der Position und den Einstand) */
  satz: number;
  /** E290: Kosten beim Kauf in US-Dollar (Pflicht, Crowd-Cap) – fehlt bei älteren Positionen */
  kostenUsd?: number;
  /** E290: Trailing erst ab diesem Plus des Hochs (fehlt = sofort) */
  trailAbProzent?: number;
  /** E290: junger Coin – Stil und Einsatz nach filter.jungeCoins */
  jung?: boolean;
}

interface PositionZeile {
  id: string;
  bot_id: string;
  mint: string;
  symbol: string;
  name: string;
  geoeffnet: number;
  token: number;
  rest_token: number;
  einsatz_sol: number;
  erloes_sol: number;
  dex_json: string | null;
}

interface Auftrag {
  botId: string;
  art: 'kauf' | 'verkauf';
  mint: string;
  symbol: string;
  name: string;
  /** Kauf: SOL; Verkauf: Token */
  menge: number;
  positionId?: string;
  grund: string;
  entschieden: number;
  ab: number;
  versuche: number;
  profil?: Omit<DexProfil, 'einstiegUsd' | 'hoechstUsd' | 'stoppUsd' | 'basisUsd' | 'satz'>;
  /** E290: Kauf per Last Call (zählt als ausstehend für die Pflicht) */
  lastCall?: boolean;
}

export interface DexBuzzQuelle {
  /** Posts auf X in den letzten `minuten` (null = unbekannt) */
  posts(mint: string, symbol: string, minuten: number): Promise<number | null>;
}

export interface DexWirt {
  db: KDB;
  uhr: Uhr;
  sicht: DexSicht;
  zufall?: () => number;
  log?: (t: string) => void;
  notaus(): boolean;
  /** dex-Bots mit Einstellung (E290: und Gruppe) */
  bots(): { id: string; status: string; kasse_sol: number; e: KryptoEinstellung; gruppe?: string | null }[];
  /** E290: Einstellungen einer Gruppe (Crowd-Cap, Rundenlänge, LLM-Deckel) */
  gruppe?(name: string): KryptoGruppenEinstellung;
  heuteSol(botId: string): number;
  entscheidung(botId: string, mint: string, symbol: string, aktion: KryptoEntscheidung['aktion'], sicherheit: number | null, grund: string, quelle: KryptoEntscheidung['quelle']): void;
  modul(botId: string, k: KryptoModulSchluessel, zeile: string, ton: KryptoModul['ton']): void;
  llm?: (a: LlmAnfrage) => Promise<LlmAntwort>;
  buzz?: DexBuzzQuelle;
  /** Backtest: Turnier-Bots entscheiden nach der Regel (Platz 1 des Briefs) */
  ohneLlm?: boolean;
}

/** Stil-Vorgaben wie im Starter-Kit: split verkauft 50 %, runner 25 %, Trail 15 % */
export function dexProfilAus(e: KryptoEinstellung, jung = false) {
  const a = e.ausstieg;
  const stil = (jung && e.filter.jungeCoins?.stil) || (a.stil ?? 'full');
  // ein erzwungener anderer Stil nimmt seine Standard-Verkaufsmenge (der eingestellte Wert gehört zum eigenen Stil)
  const eigenerStil = stil === (a.stil ?? 'full');
  return {
    stil,
    tpProzent: a.takeProfit[0]?.beiProzent ?? 20,
    tpVerkaufProzent: stil === 'full' ? 100 : ((eigenerStil ? a.tpVerkaufProzent : undefined) ?? (stil === 'split' ? 50 : 25)),
    slProzent: a.stopLossProzent,
    trailProzent: a.runnerTrailProzent ?? a.trailingProzent ?? 15,
    maxHaltMinuten: a.maxHaltMinuten,
    liqNotausUsd: a.liquiditaetNotausUsd ?? 0,
    runner: false,
    tpErledigt: false,
    trailAbProzent: a.trailAbProzent ?? 0,
    ...(jung ? { jung: true } : {}),
  };
}

/** E290: Pool jünger als filter.jungeCoins.unterMinuten */
export function istJung(e: KryptoEinstellung, s: Pick<DexStand, 'erstellt'>, jetzt: number) {
  const j = e.filter.jungeCoins;
  return !!j && s.erstellt != null && jetzt - s.erstellt < j.unterMinuten * MINUTE;
}

export function dexProfilText(p: Pick<DexProfil, 'stil' | 'tpProzent' | 'tpVerkaufProzent' | 'slProzent' | 'trailProzent' | 'maxHaltMinuten'> & Partial<Pick<DexProfil, 'trailAbProzent' | 'jung'>>) {
  const stil = p.stil === 'full' ? 'alles' : `${p.tpVerkaufProzent} %, Rest läuft (Trail ${p.trailProzent} %${p.trailAbProzent ? ` ab +${p.trailAbProzent} %` : ''})`;
  return `TP +${p.tpProzent} % (${stil}) · SL −${p.slProzent} %${p.maxHaltMinuten > 0 ? ` · ≤ ${p.maxHaltMinuten} min` : ''}${p.jung ? ' · junger Coin' : ''}`;
}

export class DexWerk {
  private auftraege: Auftrag[] = [];
  private zuletztEinstieg = new Map<string, number>();
  private einstiegLaeuft = new Set<string>();
  private geprueft = new Map<string, number>();
  private llmHeute = new Map<string, { tag: number; n: number }>();
  /** E290: letzter Last Call je Bot */
  private lastCallZuletzt = new Map<string, number>();

  constructor(private w: DexWirt) {}

  private flat(e: KryptoEinstellung) {
    return e.simulation.gebuehrModell === 'flat';
  }

  private satzFlat(e: KryptoEinstellung) {
    return (e.simulation.gebuehrProSeiteProzent ?? 0.5) / 100;
  }

  private netz(e: KryptoEinstellung) {
    return this.flat(e) ? 0 : GRUNDGEBUEHR_SOL + e.simulation.prioritaetSol;
  }

  /** Gebührensatz je Seite (Anteil) und ob er belegt ist */
  satz(e: KryptoEinstellung, s: DexStand) {
    if (this.flat(e)) return { satz: this.satzFlat(e), belegt: true };
    const g = poolGebuehr(s);
    return { satz: g.prozent / 100, belegt: g.belegt };
  }

  private offene(botId?: string): PositionZeile[] {
    return (botId
      ? this.w.db.prepare("SELECT * FROM positionen WHERE offen = 1 AND markt = 'dex' AND bot_id = ?").all(botId)
      : this.w.db.prepare("SELECT * FROM positionen WHERE offen = 1 AND markt = 'dex'").all()) as PositionZeile[];
  }

  /** Mints offener dex-Positionen und Aufträge (der Markt fragt sie immer ab) */
  gehalten(): Set<string> {
    return new Set([...this.offene().map((p) => p.mint), ...this.auftraege.map((a) => a.mint)]);
  }

  /** Wert einer offenen dex-Position in SOL (nach Verkaufsgebühr, ohne Preiseinfluss) – null ohne Kurs */
  wertSol(p: { mint: string; rest_token: number; dex_json?: string | null }): number | null {
    const s = this.w.sicht.stand(p.mint);
    const sol = s?.solUsd ?? this.w.sicht.solUsd();
    if (!s || !sol) return null;
    const pr = p.dex_json ? (JSON.parse(p.dex_json) as DexProfil) : null;
    return (p.rest_token * s.preisUsd * (1 - (pr?.satz ?? 0))) / sol;
  }

  /** aktuelle Lage einer Position (Terminal) */
  profil(p: { dex_json?: string | null }): DexProfil | null {
    return p.dex_json ? (JSON.parse(p.dex_json) as DexProfil) : null;
  }

  /** Bot gelöscht → seine Aufträge weg */
  vergessen(botId: string) {
    this.auftraege = this.auftraege.filter((a) => a.botId !== botId);
    this.zuletztEinstieg.delete(botId);
  }

  async takt() {
    const jetzt = this.w.uhr.jetzt();
    if (this.w.notaus()) this.allesVerkaufen('Not-Aus', jetzt);
    this.auftraegeAusfuehren(jetzt);
    this.ausstiegePruefen(jetzt);
    if (this.w.notaus()) return;
    const warten: Promise<void>[] = [];
    for (const b of this.w.bots()) {
      if (b.status !== 'laeuft' || this.einstiegLaeuft.has(b.id)) continue;
      // E290: Last Call – unabhängig vom Takt, höchstens alle 8 min, nur im Fenster der Runde
      const lc = this.lastCallFaellig(b.id, b.e, jetzt);
      if (lc) {
        this.lastCallZuletzt.set(b.id, jetzt);
        this.einstiegLaeuft.add(b.id);
        warten.push(
          this.lastCall(b.id, b.e, jetzt, lc)
            .catch((err) => this.w.log?.(`dex-Last-Call ${b.e.name}: ${(err as Error).message}`))
            .finally(() => this.einstiegLaeuft.delete(b.id)),
        );
        continue;
      }
      const takt = (b.e.regeln.taktMinuten ?? 1) * MINUTE;
      const zuletzt = this.zuletztEinstieg.get(b.id);
      if (zuletzt != null && jetzt - zuletzt < takt - 1000) continue;
      this.zuletztEinstieg.set(b.id, jetzt);
      this.einstiegLaeuft.add(b.id);
      warten.push(
        this.einstieg(b.id, b.e, jetzt)
          .catch((err) => this.w.log?.(`dex-Einstieg ${b.e.name}: ${(err as Error).message}`))
          .finally(() => this.einstiegLaeuft.delete(b.id)),
      );
    }
    // im Backtest auf die Entscheidung warten (kein LLM, nur X-Buzz aus der Aufzeichnung); live läuft der Takt weiter
    if (this.w.ohneLlm) await Promise.all(warten);
  }

  // ---- Einstieg ----------------------------------------------------------------------------------------------------

  private reserviert(botId: string) {
    return this.auftraege.filter((a) => a.botId === botId && a.art === 'kauf').reduce((x, a) => x + a.menge, 0);
  }

  private async einstieg(botId: string, e: KryptoEinstellung, jetzt: number) {
    const sicht = this.w.sicht;
    const sol = sicht.solUsd();
    const offen = this.offene(botId);
    const ausstehend = this.auftraege.filter((a) => a.botId === botId && a.art === 'kauf').length;
    if (offen.length + ausstehend >= e.limits.maxOffen) return this.w.modul(botId, 'gate', `${offen.length} offen = Höchstzahl`, 'neutral');
    if (!sol) return this.w.modul(botId, 'gate', 'kein SOL-Kurs – wartet', 'neutral');
    const heute = this.w.heuteSol(botId);
    const grenzeSol = e.limits.maxTagesverlustUsd != null ? e.limits.maxTagesverlustUsd / sol : e.limits.maxTagesverlustSol;
    if (heute <= -grenzeSol) return this.w.modul(botId, 'gate', `Tagesverlust erreicht (${(heute * sol).toFixed(0)} $)`, 'schlecht');
    const halten = new Set(offen.map((p) => p.mint));
    const alle = sicht.kandidaten(jetzt).filter((s) => !halten.has(s.mint));
    const gruende = new Map<string, number>();
    const durch: DexKandidat[] = [];
    for (const s of alle) {
      const h = sicht.historie(s.mint, jetzt);
      const g = dexFilter(e, s, h, jetzt);
      if (g) gruende.set(g.replace(/[\d.,]+/g, '#'), (gruende.get(g.replace(/[\d.,]+/g, '#')) ?? 0) + 1);
      else durch.push({ s, h, buzz: null });
    }
    this.w.modul(botId, 'volumen', `${durch.length} von ${alle.length} bestehen die Filter`, durch.length ? 'gut' : 'neutral');
    if (!durch.length) return;
    // X-Buzz nur für die besten Kandidaten nach Volumen (spart Abfragen)
    const minBuzz = buzzMindestens(e);
    let kandidaten = durch;
    if (minBuzz != null) {
      const fragen = [...durch].sort((a, b) => b.s.volH1 - a.s.volH1).slice(0, Math.min(10, (e.regeln.topN ?? 3) * 2));
      for (const k of fragen) k.buzz = this.w.buzz ? await this.w.buzz.posts(k.s.mint, k.s.symbol, buzzMinuten(e)).catch(() => null) : null;
      kandidaten = [];
      let ersteSperre: string | null = null;
      for (const k of fragen) {
        const sp = buzzSperre(e, k);
        if (sp) ersteSperre ??= `${k.s.symbol}: ${sp}`;
        else kandidaten.push(k);
      }
      this.w.modul(botId, 'x', kandidaten.length ? `${kandidaten.length} mit genug X-Posts` : (ersteSperre ?? 'kein X-Buzz'), kandidaten.length ? 'gut' : 'schlecht');
      if (!kandidaten.length) {
        this.w.entscheidung(botId, fragen[0]!.s.mint, fragen[0]!.s.symbol, 'hold', null, ersteSperre ?? 'kein Kandidat mit X-Buzz', 'regeln');
        return;
      }
    }
    const rang = dexSortieren(e, kandidaten, jetzt).slice(0, e.regeln.topN ?? 3);
    let wahl: DexKandidat | null = rang[0]!;
    let grund = `Platz 1 (${e.regeln.sortierung ?? 'trending'}) von ${durch.length} Kandidaten`;
    let quelle: KryptoEntscheidung['quelle'] = 'regeln';
    let sicherheit: number | null = null;
    if (e.art === 'turnier') {
      const r = await this.turnierFragen(botId, e, rang, jetzt, sol, offen.length);
      if (r.art === 'llm') {
        quelle = 'llm';
        sicherheit = r.sicherheit;
        if (!r.wahl) {
          this.w.entscheidung(botId, rang[0]!.s.mint, rang[0]!.s.symbol, 'hold', r.sicherheit, `LLM: ${r.grund}`.slice(0, 500), 'llm');
          return;
        }
        wahl = r.wahl;
        grund = `LLM: ${r.grund}`;
      } else grund = `${r.grund} – Regel: ${grund}`;
    }
    if (!wahl) return;
    this.kaufen(botId, e, wahl.s, sol, `${grund}`.slice(0, 450), quelle, sicherheit, jetzt);
  }

  /** E278: Brief an das LLM (Persönlichkeit + Strategie im prompt) – Antwort nur mit einem Mint aus dem Brief */
  private async turnierFragen(botId: string, e: KryptoEinstellung, rang: DexKandidat[], jetzt: number, sol: number, offen: number): Promise<{ art: 'llm'; wahl: DexKandidat | null; grund: string; sicherheit: number } | { art: 'regel'; grund: string }> {
    if (this.w.ohneLlm) return { art: 'regel', grund: 'Backtest ohne LLM' };
    if (!this.w.llm) return { art: 'regel', grund: 'LLM nicht verfügbar' };
    const tag = Math.floor(jetzt / 86_400_000);
    const z = this.llmHeute.get(botId);
    const n = z?.tag === tag ? z.n : 0;
    if (n >= e.limits.maxLlmProTag) return { art: 'regel', grund: `LLM-Tageslimit (${e.limits.maxLlmProTag}) erreicht` };
    this.llmHeute.set(botId, { tag, n: n + 1 });
    const kasse = this.w.bots().find((b) => b.id === botId)?.kasse_sol ?? 0;
    const brief = rang.map((k, i) => ({
      platz: i + 1,
      mint: k.s.mint,
      symbol: k.s.symbol,
      name: k.s.name,
      dex: k.s.dex,
      preisUsd: k.s.preisUsd,
      liquiditaetUsd: Math.round(k.s.liqUsd),
      marktwertUsd: k.s.mcap != null ? Math.round(k.s.mcap) : null,
      alterMin: k.s.erstellt != null ? Math.round((jetzt - k.s.erstellt) / MINUTE) : null,
      aenderungM5: k.s.chgM5,
      aenderungH1: k.s.chgH1,
      volumenUsdM5: Math.round(k.s.volM5),
      volumenUsdH1: Math.round(k.s.volH1),
      tradesH1: k.s.txH1,
      kaeufeM5: k.s.kaeufeM5,
      verkaeufeM5: k.s.verkaeufeM5,
      abstand60minHochProzent: k.h.abHochProzent != null ? +k.h.abHochProzent.toFixed(1) : null,
      beobachtetMin: Math.round(k.h.spanneMin),
      merkmale: k.s.tags,
      xPosts: k.buzz,
    }));
    try {
      this.w.modul(botId, 'gate', 'LLM liest den Brief …', 'neutral');
      const a = await this.w.llm({
        botId,
        botName: e.name,
        prompt: e.prompt,
        art: 'turnier',
        budget: this.llmBudget(botId, e),
        daten: {
          regeln: 'Paper Trading. Wähle höchstens EINEN Token aus dem Brief (mint genau so) oder keinen (action "hold"). Ausstiege setzt der Code.',
          kasseUsd: Math.round(kasse * sol),
          einsatzUsd: Math.round(this.einsatzSol(e, kasse, sol) * sol),
          offenePositionen: offen,
          ausstieg: dexProfilText({ ...dexProfilAus(e) }),
          sortierung: e.regeln.sortierung ?? 'trending',
          ...(e.regeln.pflicht?.an ? { pflicht: this.pflichtText(botId, e, jetzt) } : {}),
          brief,
        },
      });
      const sicher = Math.max(0, Math.min(1, a.confidence));
      const wahl = a.action === 'buy' ? (rang.find((k) => k.s.mint === a.token) ?? null) : null;
      if (a.action === 'buy' && !wahl) return { art: 'llm', wahl: null, grund: `wollte ${a.token.slice(0, 12)} kaufen – nicht im Brief, abgelehnt`, sicherheit: sicher };
      if (wahl && sicher < e.minSicherheit) return { art: 'llm', wahl: null, grund: `will ${wahl.s.symbol}, Sicherheit ${sicher.toFixed(2)} < ${e.minSicherheit} – ${a.reason}`, sicherheit: sicher };
      return { art: 'llm', wahl, grund: a.reason, sicherheit: sicher };
    } catch (err) {
      return { art: 'regel', grund: `LLM: ${(err as Error).message}`.slice(0, 200) };
    }
  }

  /** E290: LLM-Budget je Bot (limits.llmBudgetUsdTag, sonst 0,10 $) und Deckel der Gruppe – das Dorf prüft beides hart */
  private llmBudget(botId: string, e: KryptoEinstellung) {
    const g = this.gruppeVon(botId);
    return { jeBotUsd: e.limits.llmBudgetUsdTag ?? 0.1, ...(g ? { gruppeUsd: g.llmTagUsd } : {}) };
  }

  private pflichtText(botId: string, e: KryptoEinstellung, jetzt: number) {
    const p = pflichtVon(e);
    const st = this.pflichtStand(botId, e, jetzt);
    return `Runde ${p.rundeMinuten} min, Minute ${Math.floor(st.minute)}: ${st.erfuellt ? 'Pflicht erfüllt' : `Pflicht offen (${Math.round(st.dollarMinuten)} von ${p.minDollarMinuten} $·min, Kauf ≥ ${p.minUsd} $ nötig; sonst Last Call ab Minute ${p.lastCallAbMin})`}`;
  }

  private einsatzSol(e: KryptoEinstellung, kasse: number, sol: number) {
    const fest = e.limits.einsatzProTradeUsd != null ? e.limits.einsatzProTradeUsd / sol : e.limits.einsatzProTradeSol;
    return Math.max(0, Math.min(fest, (kasse * e.limits.positionProzent) / 100));
  }

  /**
   * E290: Einsatz in SOL für einen Kauf – normaler Einsatz (Last Call: mindestens minUsd), junge Coins höchstens jungeCoins.maxUsd,
   * Crowd-Cap der Gruppe (Bots je Coin und Runde, offene Kosten je Coin; Überlauf für Bots ohne erfüllte Pflicht). null + Grund = kein Kauf.
   */
  private einsatzFuer(botId: string, e: KryptoEinstellung, s: DexStand, sol: number, jetzt: number, lastCall: boolean): { menge: number; hinweis: string[] } | { grund: string } {
    const bot = this.w.bots().find((b) => b.id === botId);
    if (!bot) return { grund: 'Bot fehlt' };
    const frei = bot.kasse_sol - this.reserviert(botId);
    const netz = this.netz(e);
    const hinweis: string[] = [];
    let menge = this.einsatzSol(e, frei, sol);
    const p = pflichtVon(e);
    if (lastCall) menge = Math.max(menge, p.minUsd / sol);
    if (istJung(e, s, jetzt)) {
      const max = e.filter.jungeCoins!.maxUsd / sol;
      if (menge > max) hinweis.push(`junger Coin: höchstens ${e.filter.jungeCoins!.maxUsd} $`);
      menge = Math.min(menge, max);
    }
    const g = bot.gruppe && this.w.gruppe ? this.w.gruppe(bot.gruppe) : null;
    if (g?.crowd.an) {
      const c = this.crowd(bot.gruppe!, s.mint, g, jetzt, botId);
      if (!c.selbst && c.bots >= g.crowd.maxBotsJeCoin) {
        // Überlauf nur für Bots mit offener Pflicht (ein Bot ohne Pflicht hat keine zu erfüllen)
        const erfuellt = !e.regeln.pflicht?.an || this.pflichtStand(botId, e, jetzt, g).erfuellt;
        if (erfuellt || c.bots >= g.crowd.ueberlauf.maxBots) return { grund: `Crowd-Cap: schon ${c.bots} Bots der Gruppe in ${s.symbol} diese Runde${erfuellt ? ' (Pflicht erfüllt – kein Überlauf)' : ''}` };
        if (menge * sol > g.crowd.ueberlauf.maxUsd) hinweis.push(`Überlauf als Bot ${c.bots + 1}: höchstens ${g.crowd.ueberlauf.maxUsd} $`);
        menge = Math.min(menge, g.crowd.ueberlauf.maxUsd / sol);
      }
      const raum = g.crowd.maxUsdJeCoin - c.offenUsd;
      if (raum < DEX_MIN_AUFTRAG_USD) return { grund: `Crowd-Cap: ${Math.round(c.offenUsd)} $ der Gruppe offen in ${s.symbol} (höchstens ${g.crowd.maxUsdJeCoin} $)` };
      if (menge * sol > raum) hinweis.push(`Crowd-Cap: noch ${Math.round(raum)} $ frei in ${s.symbol}`);
      menge = Math.min(menge, raum / sol);
    }
    if (lastCall && menge * sol < p.minUsd - 1e-6) return { grund: `Einsatz ${Math.round(menge * sol)} $ < Pflicht ${p.minUsd} $ (${hinweis.join(', ') || 'Grenzen'})` };
    if (menge * sol < 1 || frei < menge + netz) return { grund: 'Kapital reicht nicht' };
    return { menge, hinweis };
  }

  /** E290: Bots der Gruppe im Coin in der laufenden Runde (gekauft oder Auftrag) und offene Kosten in US-Dollar */
  private crowd(gruppe: string, mint: string, g: KryptoGruppenEinstellung, jetzt: number, botId: string) {
    const ids = new Set(this.w.bots().filter((b) => b.gruppe === gruppe).map((b) => b.id));
    const { beginn } = rundeVon(jetzt, g.rundeMinuten);
    const kaeufer = new Set((this.w.db.prepare("SELECT DISTINCT bot_id FROM trades WHERE mint = ? AND art = 'kauf' AND zeit >= ?").all(mint, beginn) as { bot_id: string }[]).map((x) => x.bot_id).filter((id) => ids.has(id)));
    const sol = this.w.sicht.solUsd() ?? 0;
    let offenUsd = 0;
    for (const p of this.w.db.prepare("SELECT bot_id, token, rest_token, einsatz_sol, dex_json FROM positionen WHERE offen = 1 AND markt = 'dex' AND mint = ?").all(mint) as { bot_id: string; token: number; rest_token: number; einsatz_sol: number; dex_json: string | null }[]) {
      if (!ids.has(p.bot_id)) continue;
      const pr = p.dex_json ? (JSON.parse(p.dex_json) as DexProfil) : null;
      offenUsd += (pr?.kostenUsd ?? p.einsatz_sol * sol) * (p.token > 0 ? p.rest_token / p.token : 1);
    }
    for (const a of this.auftraege) {
      if (a.art !== 'kauf' || a.mint !== mint || !ids.has(a.botId)) continue;
      kaeufer.add(a.botId);
      offenUsd += a.menge * sol;
    }
    return { bots: kaeufer.size, offenUsd, selbst: kaeufer.has(botId) };
  }

  // ---- Pflicht und Last Call (E290) --------------------------------------------------------------------------------

  /** Positionen eines Bots seit `ab` für die Pflicht-Rechnung (Kosten aus dem Profil, sonst Einsatz × heutiger SOL-Kurs) */
  private pflichtPositionen(botId: string, ab: number): (PflichtPosition & { gewinnSol: number | null })[] {
    const sol = this.w.sicht.solUsd() ?? 0;
    const zeilen = this.w.db.prepare("SELECT id, geoeffnet, geschlossen, token, einsatz_sol, gewinn_sol, dex_json FROM positionen WHERE bot_id = ? AND markt = 'dex' AND (geschlossen IS NULL OR geschlossen >= ?) AND geoeffnet >= ?").all(botId, ab, ab - 7 * 86_400_000) as { id: string; geoeffnet: number; geschlossen: number | null; token: number; einsatz_sol: number; gewinn_sol: number | null; dex_json: string | null }[];
    if (!zeilen.length) return [];
    const verkaeufe = new Map<string, { zeit: number; anteil: number }[]>();
    for (const t of this.w.db.prepare(`SELECT position_id, zeit, token FROM trades WHERE art = 'verkauf' AND position_id IN (${zeilen.map(() => '?').join(',')})`).all(...zeilen.map((z) => z.id)) as { position_id: string; zeit: number; token: number }[]) {
      const tok = zeilen.find((z) => z.id === t.position_id)!.token;
      const l = verkaeufe.get(t.position_id) ?? [];
      l.push({ zeit: t.zeit, anteil: tok > 0 ? t.token / tok : 1 });
      verkaeufe.set(t.position_id, l);
    }
    return zeilen.map((z) => {
      const pr = z.dex_json ? (JSON.parse(z.dex_json) as DexProfil) : null;
      return { geoeffnet: z.geoeffnet, geschlossen: z.geschlossen, kostenUsd: pr?.kostenUsd ?? z.einsatz_sol * sol, verkaeufe: verkaeufe.get(z.id) ?? [], gewinnSol: z.gewinn_sol };
    });
  }

  /** Pflicht des Bots in der laufenden Runde (offene Kaufaufträge ≥ minUsd zählen als „auf Kurs“) */
  pflichtStand(botId: string, e: KryptoEinstellung, jetzt: number, g?: KryptoGruppenEinstellung | null) {
    const p = pflichtVon(e);
    const r = rundeVon(jetzt, e.regeln.pflicht?.rundeMinuten ?? g?.rundeMinuten ?? p.rundeMinuten);
    const a = pflichtAuswerten(this.pflichtPositionen(botId, r.beginn), p, r.beginn, r.ende, jetzt);
    const sol = this.w.sicht.solUsd() ?? 0;
    const ausstehend = this.auftraege.some((x) => x.botId === botId && x.art === 'kauf' && x.menge * sol >= p.minUsd - 1e-6);
    return { ...r, ...a, aufKurs: a.aufKurs || ausstehend };
  }

  /** Last Call fällig? (Pflicht an, im Fenster, nicht erfüllt und nicht mehr auf Kurs, ≥ 8 min seit dem letzten in dieser Runde) */
  private lastCallFaellig(botId: string, e: KryptoEinstellung, jetzt: number) {
    const p = e.regeln.pflicht;
    if (!p?.an) return null;
    const r = rundeVon(jetzt, p.rundeMinuten);
    if (r.minute < p.lastCallAbMin || r.minute >= p.lastCallBisMin) return null;
    const z = this.lastCallZuletzt.get(botId);
    if (z != null && z >= r.beginn && jetzt - z < LAST_CALL_ABSTAND_MS) return null;
    const st = this.pflichtStand(botId, e, jetzt);
    return st.erfuellt || st.aufKurs ? null : st;
  }

  /** Last Call: bester Kandidat der Sortierung, der die harten Sperren besteht – ohne LLM, ohne weiche Signale, Einsatz ≥ minUsd */
  private async lastCall(botId: string, e: KryptoEinstellung, jetzt: number, st: { minute: number; dollarMinuten: number }) {
    const p = pflichtVon(e);
    const kopf = `last call (Minute ${Math.floor(st.minute)} der Runde, ${Math.round(st.dollarMinuten)} von ${p.minDollarMinuten} $·min)`;
    const verfehlt = (mint: string, symbol: string, grund: string) => {
      this.w.modul(botId, 'gate', `Pflicht verfehlt: ${grund}`.slice(0, 60), 'schlecht');
      this.w.entscheidung(botId, mint, symbol, 'hold', null, `pflicht verfehlt: ${grund} – ${kopf}`.slice(0, 500), 'code');
    };
    const sicht = this.w.sicht;
    const sol = sicht.solUsd();
    if (!sol) return verfehlt('-', '-', 'kein SOL-Kurs');
    const offen = this.offene(botId);
    const ausstehend = this.auftraege.filter((a) => a.botId === botId && a.art === 'kauf').length;
    if (offen.length + ausstehend >= e.limits.maxOffen) return verfehlt('-', '-', `${offen.length} Positionen offen = Höchstzahl`);
    const grenzeSol = e.limits.maxTagesverlustUsd != null ? e.limits.maxTagesverlustUsd / sol : e.limits.maxTagesverlustSol;
    if (this.w.heuteSol(botId) <= -grenzeSol) return verfehlt('-', '-', 'Tagesverlust erreicht');
    const halten = new Set(offen.map((x) => x.mint));
    const alle = sicht.kandidaten(jetzt).filter((s) => !halten.has(s.mint));
    const durch: DexKandidat[] = [];
    let ersteSperre: string | null = null;
    for (const s of alle) {
      const h = sicht.historie(s.mint, jetzt);
      const g = dexHarteSperre(e, s, h, jetzt);
      if (g) ersteSperre ??= `${s.symbol}: ${g}`;
      else durch.push({ s, h, buzz: null });
    }
    if (!durch.length) return verfehlt('-', '-', alle.length ? `kein Kandidat besteht die harten Sperren (${alle.length} geprüft, z. B. ${ersteSperre})` : 'keine Kandidaten im Markt');
    const rang = dexSortieren(e, durch, jetzt);
    let letzter = '';
    for (let i = 0; i < rang.length; i++) {
      const k = rang[i]!;
      const x = this.einsatzFuer(botId, e, k.s, sol, jetzt, true);
      if ('grund' in x) {
        letzter = `${k.s.symbol}: ${x.grund}`;
        if (x.grund === 'Kapital reicht nicht') break;
        continue;
      }
      const grund = `${kopf}: Platz ${i + 1} (${e.regeln.sortierung ?? 'trending'}, nur harte Sperren) von ${durch.length}${x.hinweis.length ? ` · ${x.hinweis.join(' · ')}` : ''}`;
      this.auftragKauf(botId, e, k.s, x.menge, sol, grund, 'code', null, jetzt, true);
      return;
    }
    verfehlt(rang[0]!.s.mint, rang[0]!.s.symbol, letzter || 'kein Kandidat');
  }

  private kaufen(botId: string, e: KryptoEinstellung, s: DexStand, sol: number, grund: string, quelle: KryptoEntscheidung['quelle'], sicherheit: number | null, jetzt: number) {
    const x = this.einsatzFuer(botId, e, s, sol, jetzt, false);
    if ('grund' in x) {
      this.w.modul(botId, 'gate', x.grund.slice(0, 60), 'schlecht');
      return this.w.entscheidung(botId, s.mint, s.symbol, 'hold', sicherheit, `Gate: ${x.grund} (${grund})`.slice(0, 500), quelle);
    }
    this.auftragKauf(botId, e, s, x.menge, sol, x.hinweis.length ? `${grund} · ${x.hinweis.join(' · ')}` : grund, quelle, sicherheit, jetzt, false);
  }

  private auftragKauf(botId: string, e: KryptoEinstellung, s: DexStand, menge: number, sol: number, grund: string, quelle: KryptoEntscheidung['quelle'], sicherheit: number | null, jetzt: number, lastCall: boolean) {
    this.w.modul(botId, 'groesse', `${(menge * sol).toFixed(0)} $ (${menge.toFixed(3)} SOL)`, 'neutral');
    this.w.modul(botId, 'gate', `${lastCall ? 'Last Call' : 'frei'} · ${s.symbol}`, 'gut');
    const profil = dexProfilAus(e, istJung(e, s, jetzt));
    const a: Auftrag = { botId, art: 'kauf', mint: s.mint, symbol: s.symbol, name: s.name, menge, grund, entschieden: jetzt, ab: jetzt + (this.flat(e) ? 0 : e.simulation.verzoegerungMs), versuche: 0, profil, ...(lastCall ? { lastCall: true } : {}) };
    this.w.entscheidung(botId, s.mint, s.symbol, 'buy', sicherheit, `${grund} · ${dexProfilText(profil)}`.slice(0, 500), quelle);
    this.auftraege.push(a);
    if (this.flat(e)) this.auftraegeAusfuehren(jetzt);
  }

  // ---- Ausführung --------------------------------------------------------------------------------------------------

  private auftraegeAusfuehren(jetzt: number) {
    const rest: Auftrag[] = [];
    for (const a of this.auftraege) {
      const bot = this.w.bots().find((b) => b.id === a.botId);
      if (!bot) continue;
      const s = this.w.sicht.stand(a.mint);
      // ausgeführt wird zum ersten Kurs NACH der Verzögerung (flat: sofort zum aktuellen)
      const bereit = s && jetzt >= a.ab && (this.flat(bot.e) || s.zeit >= a.ab);
      if (!bereit) {
        if (a.art === 'kauf' && jetzt - a.entschieden > 5 * MINUTE) this.w.entscheidung(a.botId, a.mint, a.symbol, 'hold', null, 'Kauf verfallen: kein Kurs nach der Verzögerung', 'code');
        else rest.push(a);
        continue;
      }
      try {
        if (a.art === 'kauf') this.kaufAusfuehren(a, bot, s);
        else if (!this.verkaufAusfuehren(a, bot.e, s)) rest.push({ ...a, ab: jetzt + 2000, versuche: a.versuche + 1 });
      } catch (err) {
        this.w.log?.(`dex ${a.art} ${a.symbol}: ${(err as Error).message}`);
      }
    }
    this.auftraege = rest;
  }

  private fehlschlag(e: KryptoEinstellung) {
    return !this.flat(e) && (this.w.zufall ?? Math.random)() * 100 < e.simulation.fehlschlagProzent;
  }

  private kaufAusfuehren(a: Auftrag, bot: { status: string; kasse_sol: number; e: KryptoEinstellung }, s: DexStand) {
    const e = bot.e;
    const jetzt = this.w.uhr.jetzt();
    const sol = s.solUsd ?? this.w.sicht.solUsd();
    const netz = this.netz(e);
    if (bot.status !== 'laeuft' || this.w.notaus() || !sol) return;
    if (bot.kasse_sol < a.menge + netz) return this.w.entscheidung(a.botId, a.mint, a.symbol, 'hold', null, 'Kauf abgebrochen: Kapital reicht nicht', 'code');
    const verz = Math.max(0, s.zeit - a.entschieden);
    if (this.fehlschlag(e)) {
      this.w.db.prepare('UPDATE bots SET kasse_sol = kasse_sol - ? WHERE id = ?').run(netz, a.botId);
      this.w.db.prepare("INSERT INTO trades (bot_id, position_id, zeit, art, mint, symbol, sol, token, preis, gebuehr_sol, netz_sol, slippage, verzoegerung_ms, grund) VALUES (?, NULL, ?, 'fehlschlag', ?, ?, 0, 0, ?, 0, ?, 0, ?, ?)").run(a.botId, jetzt, a.mint, a.symbol, s.preisUsd / sol, netz, verz, 'Kauf-Transaktion fehlgeschlagen (simuliert) – Netzgebühr bezahlt');
      return;
    }
    const { satz, belegt } = this.satz(e, s);
    const betragUsd = a.menge * sol;
    const gebuehrUsd = betragUsd * satz;
    const einfluss = this.flat(e) ? 0 : preisEinfluss(betragUsd - gebuehrUsd, s.liqUsd);
    const ausfuehrUsd = s.preisUsd * (1 + einfluss);
    const token = (betragUsd - gebuehrUsd) / ausfuehrUsd;
    const p = a.profil!;
    const profil: DexProfil = { ...p, einstiegUsd: s.preisUsd, hoechstUsd: s.preisUsd, stoppUsd: s.preisUsd * (1 - p.slProzent / 100), basisUsd: betragUsd, satz, kostenUsd: betragUsd };
    const id = crypto.randomUUID();
    const preisSol = a.menge / token;
    this.w.db.transaction(() => {
      this.w.db.prepare('UPDATE bots SET kasse_sol = kasse_sol - ? WHERE id = ?').run(a.menge + netz, a.botId);
      this.w.db
        .prepare("INSERT INTO positionen (id, bot_id, mint, symbol, name, geoeffnet, token, rest_token, einsatz_sol, einstieg_preis, einstieg_spot, hoechst, markt, dex_json) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'dex', ?)")
        .run(id, a.botId, a.mint, a.symbol, a.name, jetzt, token, token, a.menge + netz, preisSol, s.preisUsd / sol, s.preisUsd / sol, JSON.stringify(profil));
      this.w.db
        .prepare("INSERT INTO trades (bot_id, position_id, zeit, art, mint, symbol, sol, token, preis, gebuehr_sol, portal_sol, netz_sol, slippage, verzoegerung_ms, grund) VALUES (?, ?, ?, 'kauf', ?, ?, ?, ?, ?, ?, 0, ?, ?, ?, ?)")
        .run(a.botId, id, jetzt, a.mint, a.symbol, a.menge, token, preisSol, gebuehrUsd / sol, netz, einfluss * 100, verz, `${a.grund}${belegt ? '' : ` · Pool-Gebühr angenommen ${(satz * 100).toFixed(2)} %`}`.slice(0, 500));
    })();
  }

  /** false = fehlgeschlagen (neuer Versuch) */
  private verkaufAusfuehren(a: Auftrag, e: KryptoEinstellung, s: DexStand, ohneFehlschlag = false): boolean {
    const p = this.w.db.prepare('SELECT * FROM positionen WHERE id = ?').get(a.positionId) as (PositionZeile & { offen: number }) | undefined;
    if (!p || !p.offen) return true;
    const jetzt = this.w.uhr.jetzt();
    const sol = s.solUsd ?? this.w.sicht.solUsd();
    if (!sol) return false;
    const netz = this.netz(e);
    const verz = Math.max(0, s.zeit - a.entschieden);
    if (!ohneFehlschlag && a.versuche < 5 && this.fehlschlag(e)) {
      this.w.db.prepare('UPDATE bots SET kasse_sol = kasse_sol - ? WHERE id = ?').run(netz, a.botId);
      this.w.db.prepare('UPDATE positionen SET erloes_sol = erloes_sol - ? WHERE id = ?').run(netz, p.id);
      this.w.db.prepare("INSERT INTO trades (bot_id, position_id, zeit, art, mint, symbol, sol, token, preis, gebuehr_sol, netz_sol, slippage, verzoegerung_ms, grund) VALUES (?, ?, ?, 'fehlschlag', ?, ?, 0, 0, ?, 0, ?, 0, ?, ?)").run(a.botId, p.id, jetzt, a.mint, a.symbol, s.preisUsd / sol, netz, verz, 'Verkauf fehlgeschlagen (simuliert) – neuer Versuch');
      return false;
    }
    const pr = JSON.parse(p.dex_json ?? '{}') as DexProfil;
    const menge = Math.min(a.menge, p.rest_token);
    let bruttoUsd = menge * s.preisUsd;
    // leerer Pool: höchstens die Hälfte der Liquidität (Starter-Kit)
    const leer = s.liqUsd < DEX_LEER_USD;
    if (leer) bruttoUsd = Math.min(bruttoUsd, s.liqUsd * 0.5);
    const satz = this.satz(e, s).satz;
    const gebuehrUsd = bruttoUsd * satz;
    const einfluss = this.flat(e) || leer ? 0 : preisEinfluss(bruttoUsd, s.liqUsd);
    const erhaltenUsd = Math.max(0, (bruttoUsd - gebuehrUsd) / (1 + einfluss));
    const erhaltenSol = erhaltenUsd / sol;
    const rest = p.rest_token - menge;
    const zu = rest <= p.token * 1e-6;
    const erloes = p.erloes_sol + erhaltenSol - netz;
    const anteil = p.rest_token > 0 ? menge / p.rest_token : 1;
    const neu: DexProfil = { ...pr, basisUsd: pr.basisUsd * (1 - anteil) };
    this.w.db.transaction(() => {
      this.w.db.prepare('UPDATE bots SET kasse_sol = kasse_sol + ? WHERE id = ?').run(erhaltenSol - netz, a.botId);
      this.w.db.prepare('UPDATE positionen SET rest_token = ?, erloes_sol = ?, offen = ?, geschlossen = ?, gewinn_sol = ?, dex_json = ? WHERE id = ?').run(zu ? 0 : rest, erloes, zu ? 0 : 1, zu ? jetzt : null, zu ? erloes - p.einsatz_sol : null, JSON.stringify(neu), p.id);
      this.w.db
        .prepare("INSERT INTO trades (bot_id, position_id, zeit, art, mint, symbol, sol, token, preis, gebuehr_sol, portal_sol, netz_sol, slippage, verzoegerung_ms, grund) VALUES (?, ?, ?, 'verkauf', ?, ?, ?, ?, ?, ?, 0, ?, ?, ?, ?)")
        .run(a.botId, p.id, jetzt, a.mint, a.symbol, erhaltenSol, menge, erhaltenSol / Math.max(menge, 1e-18), gebuehrUsd / sol, netz, einfluss * 100, verz, `${a.grund}${leer ? ' · Pool fast leer' : ''}`.slice(0, 500));
    })();
    return true;
  }

  private verkaufen(p: PositionZeile, e: KryptoEinstellung, menge: number, grund: string, jetzt: number, modul: KryptoModulSchluessel) {
    if (this.auftraege.some((a) => a.positionId === p.id)) return;
    const a: Auftrag = { botId: p.bot_id, art: 'verkauf', mint: p.mint, symbol: p.symbol, name: p.name, menge, positionId: p.id, grund, entschieden: jetzt, ab: jetzt + (this.flat(e) ? 0 : e.simulation.verzoegerungMs), versuche: 0 };
    this.w.entscheidung(p.bot_id, p.mint, p.symbol, 'sell', null, grund, 'code');
    this.w.modul(p.bot_id, modul, `${p.symbol}: ${grund}`.slice(0, 60), modul === 'tp' ? 'gut' : 'schlecht');
    this.auftraege.push(a);
    if (this.flat(e)) this.auftraegeAusfuehren(jetzt);
  }

  private allesVerkaufen(grund: string, jetzt: number) {
    const bots = new Map(this.w.bots().map((b) => [b.id, b.e]));
    this.auftraege = this.auftraege.filter((a) => a.art === 'verkauf');
    for (const p of this.offene()) {
      const e = bots.get(p.bot_id);
      if (e) this.verkaufen(p, e, p.rest_token, grund, jetzt, 'sl');
    }
  }

  /** Datenende im Backtest: zum letzten Kurs verkaufen (ohne Fehlschlag) */
  datenEnde(mint: string, grund: string): number {
    const s = this.w.sicht.stand(mint);
    if (!s) return 0;
    const bots = new Map(this.w.bots().map((b) => [b.id, b.e]));
    const jetzt = this.w.uhr.jetzt();
    let n = 0;
    for (const p of this.offene()) {
      if (p.mint !== mint) continue;
      const e = bots.get(p.bot_id);
      if (!e) continue;
      this.auftraege = this.auftraege.filter((a) => a.positionId !== p.id);
      this.w.entscheidung(p.bot_id, mint, p.symbol, 'sell', null, grund, 'code');
      if (this.verkaufAusfuehren({ botId: p.bot_id, art: 'verkauf', mint, symbol: p.symbol, name: p.name, menge: p.rest_token, positionId: p.id, grund, entschieden: jetzt, ab: jetzt, versuche: 0 }, e, s, true)) n++;
    }
    return n;
  }

  private gruppeVon(botId: string): KryptoGruppenEinstellung | null {
    const g = this.w.bots().find((b) => b.id === botId)?.gruppe;
    return g && this.w.gruppe ? this.w.gruppe(g) : null;
  }

  /**
   * E290: Runden-Bilanz (Rangliste wie im Turnier): Netto je Runde (geschlossene Positionen, zum heutigen SOL-Kurs), Runden im Plus,
   * Pflicht erfüllt x/y – abgeschlossene Runden seit `seit` (höchstens die letzten RUNDEN_MAX), dazu die laufende Runde.
   */
  runden(botId: string, e: KryptoEinstellung, seit: number, gruppe?: string | null): KryptoRunden {
    const g = gruppe && this.w.gruppe ? this.w.gruppe(gruppe) : null;
    const minuten = rundeMinutenVon(e, g);
    const ms = minuten * MINUTE;
    const jetzt = this.w.uhr.jetzt();
    const laufend = rundeVon(jetzt, minuten);
    const erste = Math.max(Math.ceil(seit / ms) * ms, laufend.beginn - RUNDEN_MAX * ms);
    const pos = this.pflichtPositionen(botId, erste);
    const p = pflichtVon(e);
    const sol = this.w.sicht.solUsd() ?? 0;
    const letzte: KryptoRunden['letzte'] = [];
    for (let b = laufend.beginn - ms; b >= erste; b -= ms) {
      // Netto der Runde = Positionen, die in ihr eröffnet und inzwischen geschlossen wurden (Glocke verkauft zu Beginn der nächsten)
      const zu = pos.filter((x) => x.geschlossen != null && x.geoeffnet >= b && x.geoeffnet < b + ms);
      const netto = zu.reduce((s, x) => s + (x.gewinnSol ?? 0), 0) * sol;
      letzte.push({ beginn: b, nettoUsd: Math.round(netto * 100) / 100, erfuellt: pflichtAuswerten(pos, p, b, b + ms, b + ms).erfuellt, trades: zu.length });
    }
    const st = pflichtAuswerten(pos, p, laufend.beginn, laufend.ende, jetzt);
    const lastCalls = (this.w.db.prepare("SELECT COUNT(*) AS n FROM entscheidungen WHERE bot_id = ? AND zeit >= ? AND grund LIKE 'last call%'").get(botId, laufend.beginn) as { n: number }).n;
    const summe = letzte.reduce((s, r) => s + r.nettoUsd, 0);
    return {
      rundeMinuten: minuten,
      anzahl: letzte.length,
      imPlus: letzte.filter((r) => r.nettoUsd > 0).length,
      pflichtErfuellt: letzte.filter((r) => r.erfuellt).length,
      nettoUsd: Math.round(summe * 100) / 100,
      nettoUsdJeRunde: letzte.length ? Math.round((summe / letzte.length) * 100) / 100 : null,
      aktuell: { beginn: laufend.beginn, minute: Math.floor(laufend.minute), erfuellt: st.erfuellt, aufKurs: st.aufKurs, dollarMinuten: Math.round(st.dollarMinuten), lastCalls },
      letzte: letzte.slice(0, 24),
    };
  }

  /** Ausstiege wie im Turnier: Liquiditäts-Notaus, Stopp (bzw. Einstand + Trailing nach dem ersten Take-Profit), Take-Profit, Haltedauer */
  private ausstiegePruefen(jetzt: number) {
    const bots = new Map(this.w.bots().map((b) => [b.id, b.e]));
    for (const p of this.offene()) {
      const e = bots.get(p.bot_id);
      const s = this.w.sicht.stand(p.mint);
      if (!e || !s || s.zeit <= p.geoeffnet || this.auftraege.some((a) => a.positionId === p.id)) continue;
      if ((this.geprueft.get(p.id) ?? 0) >= s.zeit) continue;
      this.geprueft.set(p.id, s.zeit);
      const pr = JSON.parse(p.dex_json ?? '{}') as DexProfil;
      const kurs = s.preisUsd;
      const plus = (kurs / pr.einstiegUsd - 1) * 100;
      if (pr.liqNotausUsd > 0 && s.liqUsd < pr.liqNotausUsd) {
        this.verkaufen(p, e, p.rest_token, `Liquidität ${Math.round(s.liqUsd)} $ < ${pr.liqNotausUsd} $ – Notausstieg`, jetzt, 'sl');
        continue;
      }
      // E290: Glocke – zum Ende der Runde, in der die Position geöffnet wurde, alles verkaufen (statt Haltedauer)
      const glocke = !!e.ausstieg.glockeZurRunde;
      if (glocke && jetzt >= rundeVon(p.geoeffnet, rundeMinutenVon(e, this.gruppeVon(p.bot_id))).ende) {
        this.verkaufen(p, e, p.rest_token, `Glocke: Rundenende (${plus >= 0 ? '+' : ''}${plus.toFixed(1)} %)`, jetzt, plus >= 0 ? 'tp' : 'sl');
        continue;
      }
      if (kurs > pr.hoechstUsd) {
        pr.hoechstUsd = kurs;
        this.w.db.prepare('UPDATE positionen SET hoechst = ?, dex_json = ? WHERE id = ?').run(s.solUsd ? kurs / s.solUsd : null, JSON.stringify(pr), p.id);
      }
      // E290: Trailing erst scharf, wenn das Hoch trailAbProzent über dem Einstieg lag
      const scharf = pr.hoechstUsd >= pr.einstiegUsd * (1 + (pr.trailAbProzent ?? 0) / 100);
      const trail = pr.runner && scharf ? pr.hoechstUsd * (1 - pr.trailProzent / 100) : 0;
      // E290: Take-Profit und Haltedauer erst nach erfüllter Pflicht (nur für Positionen aus der laufenden Runde)
      const warten = (): boolean => {
        if (!e.ausstieg.mindestHaltenBisPflicht) return false;
        const st = this.pflichtStand(p.bot_id, e, jetzt, this.gruppeVon(p.bot_id));
        if (p.geoeffnet < st.beginn || st.erfuellt) return false;
        this.w.modul(p.bot_id, 'tp', `${p.symbol}: hält bis Pflicht (${Math.round(st.dollarMinuten)} $·min)`.slice(0, 60), 'neutral');
        return true;
      };
      const stopp = Math.max(pr.stoppUsd, trail);
      if (kurs <= stopp) {
        const art = pr.runner && trail >= pr.stoppUsd ? `Runner-Trailing ${((kurs / pr.hoechstUsd - 1) * 100).toFixed(1)} % vom Hoch` : pr.runner ? 'Runner-Stopp auf Einstand' : `Stop-Loss ${plus.toFixed(1)} %`;
        this.verkaufen(p, e, p.rest_token, art, jetzt, 'sl');
      } else if (!pr.tpErledigt && plus >= pr.tpProzent && !warten()) {
        const alles = pr.tpVerkaufProzent >= 100;
        const menge = alles ? p.rest_token : (p.rest_token * pr.tpVerkaufProzent) / 100;
        if (!alles) {
          // Rest läuft: Stopp auf Einstand (Rest-Einstand ÷ Rest-Token ÷ (1 − Gebühr)) + Trailing vom Hoch
          const restBasis = pr.basisUsd * (1 - pr.tpVerkaufProzent / 100);
          const restToken = p.rest_token - menge;
          Object.assign(pr, { tpErledigt: true, runner: true, stoppUsd: restToken > 0 ? restBasis / restToken / (1 - pr.satz) : pr.stoppUsd });
          this.w.db.prepare('UPDATE positionen SET tp_stufe = 1, dex_json = ? WHERE id = ?').run(JSON.stringify(pr), p.id);
        }
        this.verkaufen(p, e, menge, `Take-Profit +${plus.toFixed(0)} % (${alles ? 'alles' : `${pr.tpVerkaufProzent} %, Rest läuft`})`, jetzt, 'tp');
      } else if (!glocke && pr.maxHaltMinuten > 0 && jetzt - p.geoeffnet >= pr.maxHaltMinuten * MINUTE && !warten()) {
        this.verkaufen(p, e, p.rest_token, `Haltedauer ${pr.maxHaltMinuten} min erreicht`, jetzt, 'sl');
      }
    }
  }
}
