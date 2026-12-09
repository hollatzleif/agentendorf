// E276: Regeln des Markts „dex“ als reine Funktionen (Paper, Backtest und Brief des Turnier-Bots rechnen damit gleich).
// Nachgebaut nach dem Starter-Kit der „Grok Arena“ (paper_bot.py: check_entry, rank_candidates, check_exits) – mit den Feldern
// der Dorf-Einstellung; ein fehlendes Feld heißt „aus“.
import type { KryptoEinstellung } from '@dorf/shared';
import type { DexStand } from './dex.js';

export interface DexHistorie {
  spanneMin: number;
  abHochProzent: number | null;
}

const pz = (x: number, d = 1) => `${x >= 0 ? '+' : ''}${x.toFixed(d)} %`;
const usd = (x: number) => `${Math.round(x).toLocaleString('de-AT')} $`;

/** Einstiegsfilter – null = besteht, sonst der Grund (wie im Starter-Kit, in dieser Reihenfolge) */
export function dexFilter(e: KryptoEinstellung, s: DexStand, h: DexHistorie, jetzt: number): string | null {
  const f = e.filter;
  if (jetzt - s.zeit > 3 * 60_000) return 'Kurs älter als 3 min';
  if (s.kaeufeM5 + s.verkaeufeM5 === 0) return 'keine Trades in den letzten 5 min';
  const liq = s.liqUsd;
  if (f.minLiquiditaetUsd != null && liq < f.minLiquiditaetUsd) return `Liquidität ${usd(liq)} < ${usd(f.minLiquiditaetUsd)}`;
  if (f.maxLiquiditaetUsd != null && liq >= f.maxLiquiditaetUsd) return `Gebühren-Bremse: Liquidität ${usd(liq)} ≥ ${usd(f.maxLiquiditaetUsd)}`;
  if (s.erstellt == null || s.erstellt > jetzt + 60_000) return 'Alter des Pools unbekannt';
  const alterMin = (jetzt - s.erstellt) / 60_000;
  if (alterMin * 60 < f.minAlterSek) return `Pool jünger als ${Math.round(f.minAlterSek / 60)} min`;
  if (alterMin * 60 >= f.maxAlterSek) return `Pool älter als ${alterText(f.maxAlterSek)}`;
  if (f.minTxH1 != null && (s.txH1 ?? 0) < f.minTxH1) return `${s.txH1 ?? 0} Trades in 1 h < ${f.minTxH1}`;
  const momentum = f.maxAenderungH1 != null || f.maxAenderungM5 != null || f.minAbsAenderungH1 != null;
  if (momentum && (s.chgH1 == null || s.chgM5 == null)) return 'Kursänderung unbekannt';
  if (f.maxAenderungH1 != null && s.chgH1! >= f.maxAenderungH1) return `nicht hinterherlaufen: 1 h ${pz(s.chgH1!)} ≥ ${pz(f.maxAenderungH1, 0)}`;
  if (f.maxAenderungM5 != null && s.chgM5! >= f.maxAenderungM5) return `nicht hinterherlaufen: 5 min ${pz(s.chgM5!)} ≥ ${pz(f.maxAenderungM5, 0)}`;
  if (f.minAbsAenderungH1 != null && Math.abs(s.chgH1!) < f.minAbsAenderungH1) return `flaches Momentum: 1 h ${pz(s.chgH1!)} innerhalb ±${f.minAbsAenderungH1} %`;
  const rug = f.maxLiqZuMcap;
  if (rug && alterMin < rug.unterStunden * 60) {
    if (!s.mcap) return `Rug-Filter: junger Pool (${Math.round(alterMin)} min), Marktwert unbekannt`;
    if (liq / s.mcap >= rug.grenze) return `Rug-Filter: junger Pool (${Math.round(alterMin)} min), Liquidität ${Math.round((100 * liq) / s.mcap)} % vom Marktwert`;
  }
  if (f.minHistorieMinuten && h.spanneMin < f.minHistorieMinuten) return `Historie ${h.spanneMin.toFixed(0)} min < ${f.minHistorieMinuten} min`;
  const r = f.ruecksetzer60m;
  if (r && h.abHochProzent != null && h.spanneMin >= 2) {
    if (h.abHochProzent > -r.minProzent) return `Rücksetzer: ${pz(h.abHochProzent)} vom 60-min-Hoch (zu nah am Hoch)`;
    if (h.abHochProzent < -r.maxProzent) return `fallendes Messer: ${pz(h.abHochProzent)} vom 60-min-Hoch`;
  }
  return null;
}

function alterText(sek: number) {
  return sek >= 86_400 ? `${+(sek / 86_400).toFixed(1)} Tage` : sek >= 3600 ? `${+(sek / 3600).toFixed(1)} h` : `${Math.round(sek / 60)} min`;
}

/** wie viele X-Posts die Strategie mindestens verlangt (null = X-Buzz wird nicht gebraucht) */
export function buzzMindestens(e: KryptoEinstellung): number | null {
  const x = e.regeln.signale?.xBuzz;
  const sort = e.regeln.sortierung;
  const basis = sort === 'buzzDip' ? 5 : sort === 'buzz' ? 1 : null;
  if (x?.an) return Math.max(x.minPosts, basis ?? 0);
  return basis;
}

/** Zeitraum der X-Abfrage in Minuten (Standard 15 wie im Starter-Kit) */
export function buzzMinuten(e: KryptoEinstellung) {
  return e.regeln.signale?.xBuzz?.minuten ?? 15;
}

export interface DexKandidat {
  s: DexStand;
  h: DexHistorie;
  /** X-Posts im Zeitraum (null = unbekannt) */
  buzz: number | null;
}

/** Sortierschlüssel (lexikografisch, größer = besser) – rank_candidates des Starter-Kits */
export function dexRangSchluessel(e: KryptoEinstellung, k: DexKandidat, jetzt: number): number[] {
  const s = k.s;
  const vh1 = s.volH1;
  const ch1 = s.chgH1 ?? 0;
  const buzz = k.buzz ?? 0;
  const dip = -20 <= ch1 && ch1 <= -5 ? 1 : 0;
  switch (e.regeln.sortierung ?? 'trending') {
    case 'trending':
      return [s.tags.includes('boost_top') || s.tags.includes('gt_trending') ? 1 : 0, dip, vh1];
    case 'buzz':
      return [buzz > 0 ? 1 : 0, buzz, dip, vh1];
    case 'volumenSpike':
      return [vh1 > 0 ? (s.volM5 * 12) / vh1 : 0, vh1];
    case 'juengste':
      return [s.erstellt != null ? -(jetzt - s.erstellt) : -Infinity, s.volM5];
    case 'buzzDip': {
      const d = k.h.abHochProzent;
      const imDip = d != null && -30 <= d && d <= -8 ? 1 : 0;
      return [buzz >= 5 && imDip ? 1 : 0, imDip, buzz, vh1];
    }
  }
}

export function dexSortieren(e: KryptoEinstellung, liste: DexKandidat[], jetzt: number): DexKandidat[] {
  const mit = liste.map((k) => ({ k, sch: dexRangSchluessel(e, k, jetzt) }));
  mit.sort((a, b) => {
    for (let i = 0; i < Math.max(a.sch.length, b.sch.length); i++) {
      const d = (b.sch[i] ?? 0) - (a.sch[i] ?? 0);
      if (d) return d;
    }
    return a.k.s.mint < b.k.s.mint ? -1 : 1;
  });
  return mit.map((x) => x.k);
}

/** Buzz-Dip verlangt einen BEOBACHTETEN Rücksetzer von 8–30 % (nicht nur die Kursänderung 1 h) */
export function buzzSperre(e: KryptoEinstellung, k: DexKandidat): string | null {
  const min = buzzMindestens(e);
  if (min == null) return null;
  if (k.buzz == null) return 'X-Buzz unbekannt (kein X-Schlüssel, Tagesdeckel erreicht oder Abfrage fehlgeschlagen) – bleibt in Cash';
  if (k.buzz < min) return `X-Buzz ${k.buzz} Posts < ${min}`;
  if (e.regeln.sortierung === 'buzzDip') {
    const d = k.h.abHochProzent;
    if (d == null || d > -8 || d < -30) return 'Buzz-Dip verlangt einen beobachteten Rücksetzer von 8–30 % vom 60-min-Hoch';
  }
  return null;
}

// ---- Gebühren (E276) -------------------------------------------------------------------------------------------------

/**
 * PumpSwap, kanonische Pools (abgeschlossene Pump.fun-Coins), Gegenwert SOL – Gesamtgebühr in % je Swap nach Marktwert in SOL.
 * Quelle: https://pump.fun/docs/fees (Stand 07.12.2026). Nicht-kanonische PumpSwap-Pools zahlen 0,30 % – DexScreener unterscheidet
 * sie nicht; der Code nimmt die Staffel (meist teurer, also vorsichtig).
 */
const PUMPSWAP_STUFEN: [number, number][] = [
  [420, 1.25], [1470, 1.2], [2460, 1.15], [3440, 1.1], [4420, 1.05], [9820, 1.0], [14740, 0.95], [19650, 0.9], [24560, 0.85], [29470, 0.8],
  [34380, 0.75], [39300, 0.7], [44210, 0.65], [49120, 0.6], [54030, 0.55], [58940, 0.525], [63860, 0.5], [68770, 0.475], [73681, 0.45],
  [78590, 0.425], [83500, 0.4], [88400, 0.375], [93330, 0.35], [98240, 0.325],
];
export function pumpswapGebuehrProzent(mcapSol: number | null): number {
  if (mcapSol == null || !Number.isFinite(mcapSol)) return 1.25;
  for (const [bis, satz] of PUMPSWAP_STUFEN) if (mcapSol < bis) return satz;
  return 0.3;
}

/** Annahme für Pools mit Gebühr je Pool (Raydium CLMM/CPMM, Meteora, Orca), solange das Dorf sie nicht je Pool abfragt */
export const DEX_GEBUEHR_ANNAHME = 1;

/** Pool-Gebühr in % je Swap; belegt = aus der Doku, sonst die vorsichtige Annahme */
export function poolGebuehr(s: Pick<DexStand, 'dex' | 'labels' | 'mcap' | 'fdv' | 'solUsd'>): { prozent: number; belegt: boolean } {
  if (s.dex === 'pumpswap') {
    const mc = s.mcap ?? s.fdv;
    return { prozent: pumpswapGebuehrProzent(mc != null && s.solUsd ? mc / s.solUsd : null), belegt: true };
  }
  // Raydium AMM v4 (DexScreener ohne Label): fest 0,25 % – https://docs.raydium.io/raydium/protocol/protocol-fees
  if (s.dex === 'raydium' && !s.labels.length) return { prozent: 0.25, belegt: true };
  return { prozent: DEX_GEBUEHR_ANNAHME, belegt: false };
}

/** Preiseinfluss nach konstantem Produkt: Gegenwert-Reserve = halbe Pool-Liquidität (US-Dollar). Kauf: Dollar → Anteil Aufpreis */
export function preisEinfluss(betragUsd: number, liqUsd: number): number {
  const r = Math.max(liqUsd / 2, 1);
  return betragUsd / r;
}

/** Turnier-Starter: ab dieser Liquidität gilt ein Pool als „leer“ (Verkauf höchstens zur Hälfte der Liquidität) */
export const DEX_LEER_USD = 1000;

/**
 * E290: nur die HARTEN Sperren für den Last Call (Turnier: Rug, Liquidität, Chase, Messer) – plus Datenqualität (Kurs frisch,
 * Pool handelt). Alter, Trades 1 h, eigene Historie, „zu nah am Hoch“, flaches Momentum und weiche Signale gelten hier nicht.
 */
export function dexHarteSperre(e: KryptoEinstellung, s: DexStand, h: DexHistorie, jetzt: number): string | null {
  const f = e.filter;
  if (jetzt - s.zeit > 3 * 60_000) return 'Kurs älter als 3 min';
  if (s.kaeufeM5 + s.verkaeufeM5 === 0) return 'keine Trades in den letzten 5 min';
  const liq = s.liqUsd;
  if (f.minLiquiditaetUsd != null && liq < f.minLiquiditaetUsd) return `Liquidität ${usd(liq)} < ${usd(f.minLiquiditaetUsd)}`;
  if (f.maxLiquiditaetUsd != null && liq >= f.maxLiquiditaetUsd) return `Gebühren-Bremse: Liquidität ${usd(liq)} ≥ ${usd(f.maxLiquiditaetUsd)}`;
  if (f.maxAenderungH1 != null || f.maxAenderungM5 != null) {
    if (s.chgH1 == null || s.chgM5 == null) return 'Kursänderung unbekannt';
    if (f.maxAenderungH1 != null && s.chgH1 >= f.maxAenderungH1) return `Chase: 1 h ${pz(s.chgH1)} ≥ ${pz(f.maxAenderungH1, 0)}`;
    if (f.maxAenderungM5 != null && s.chgM5 >= f.maxAenderungM5) return `Chase: 5 min ${pz(s.chgM5)} ≥ ${pz(f.maxAenderungM5, 0)}`;
  }
  const rug = f.maxLiqZuMcap;
  if (rug) {
    if (s.erstellt == null) return 'Rug-Filter: Alter des Pools unbekannt';
    const alterMin = (jetzt - s.erstellt) / 60_000;
    if (alterMin < rug.unterStunden * 60) {
      if (!s.mcap) return `Rug-Filter: junger Pool (${Math.round(alterMin)} min), Marktwert unbekannt`;
      if (liq / s.mcap >= rug.grenze) return `Rug-Filter: junger Pool (${Math.round(alterMin)} min), Liquidität ${Math.round((100 * liq) / s.mcap)} % vom Marktwert`;
    }
  }
  const r = f.ruecksetzer60m;
  if (r && h.abHochProzent != null && h.spanneMin >= 2 && h.abHochProzent < -r.maxProzent) return `fallendes Messer: ${pz(h.abHochProzent)} vom 60-min-Hoch`;
  return null;
}
