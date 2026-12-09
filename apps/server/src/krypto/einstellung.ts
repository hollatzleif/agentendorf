// E227: Einstellungen eines Bots – per Zod geprüft. Die Grenzen sind bewusst eng (Paper Trading, kein Hebel).
import { z } from 'zod';
import { KRYPTO_BANDIT_STANDARD, KRYPTO_RL_STANDARD, KRYPTO_TURNIER_LLM_BOT_MAX_USD, KRYPTO_TURNIER_LLM_GRUPPE_MAX_USD, KRYPTO_PFLICHT_STANDARD, type KryptoEinstellung } from '@dorf/shared';

const zahl = (min: number, max: number) => z.number().finite().min(min).max(max);
const TakeProfit = z.array(z.object({ beiProzent: zahl(1, 100_000), verkaufProzent: zahl(1, 100) }).strict()).max(6);
// E252: Variante des Lern-Bots
const BanditArm = z
  .object({
    name: z.string().trim().min(1).max(24),
    minPunkte: zahl(0, 100),
    takeProfit: TakeProfit.min(1),
    stopLossProzent: zahl(1, 99),
    trailingProzent: zahl(0, 99),
    maxHaltMinuten: zahl(1, 7 * 24 * 60),
  })
  .strict();

// E290: Pflicht je Runde – Fenster des Last Call innerhalb der Runde
export const Pflicht = z
  .object({
    an: z.boolean(),
    rundeMinuten: z.number().int().min(5).max(24 * 60).default(KRYPTO_PFLICHT_STANDARD.rundeMinuten),
    minUsd: zahl(1, 1_000_000).default(KRYPTO_PFLICHT_STANDARD.minUsd),
    minDollarMinuten: zahl(0, 1e9).default(KRYPTO_PFLICHT_STANDARD.minDollarMinuten),
    lastCallAbMin: zahl(0, 24 * 60).default(KRYPTO_PFLICHT_STANDARD.lastCallAbMin),
    lastCallBisMin: zahl(0, 24 * 60).default(KRYPTO_PFLICHT_STANDARD.lastCallBisMin),
  })
  .strict()
  .refine((p) => p.lastCallAbMin < p.lastCallBisMin && p.lastCallBisMin <= p.rundeMinuten, { message: 'Pflicht: lastCallAbMin < lastCallBisMin ≤ rundeMinuten' });

// E290: Gruppen-Einstellung (Teil-Änderungen werden im Werk zusammengeführt und danach ganz geprüft)
export const GruppenEinstellungSchema = z
  .object({
    rundeMinuten: z.number().int().min(5).max(24 * 60),
    crowd: z
      .object({
        an: z.boolean(),
        maxBotsJeCoin: z.number().int().min(1).max(50),
        maxUsdJeCoin: zahl(1, 10_000_000),
        ueberlauf: z.object({ maxBots: z.number().int().min(0).max(50), maxUsd: zahl(0, 1_000_000) }).strict(),
      })
      .strict()
      .refine((c) => c.ueberlauf.maxBots === 0 || c.ueberlauf.maxBots >= c.maxBotsJeCoin, { message: 'Überlauf: maxBots muss 0 oder mindestens maxBotsJeCoin sein' }),
    llmTagUsd: zahl(0, KRYPTO_TURNIER_LLM_GRUPPE_MAX_USD),
  })
  .strict();

export const EinstellungSchema = z
  .object({
    name: z.string().trim().min(1).max(40),
    avatar: z.string().trim().min(1).max(8),
    // E235: rl = Muster-Modell + RL-Agent, nur Paper Trading
    art: z.enum(['regeln', 'prompt', 'rl', 'bandit', 'turnier']),
    // E276: Markt (fehlt = pumpfun)
    markt: z.enum(['pumpfun', 'dex']).optional(),
    // E252: Lern-Bot – 2 bis 10 Varianten mit eindeutigen Namen
    bandit: z
      .object({ arme: z.array(BanditArm).min(2).max(10), vorwissen: zahl(1, 20).default(3) })
      .strict()
      .refine((b) => new Set(b.arme.map((a) => a.name)).size === b.arme.length, { message: 'Varianten brauchen eindeutige Namen' })
      .optional(),
    // E236: maxAbsturz optional (alte rl-Objekte ohne Feld bleiben gültig; der Motor nimmt dann den Standard 0,35)
    rl: z.object({ minSicherheit: zahl(0, 1), erkunden: zahl(0, 0.3), nachschuss: z.boolean(), maxAbsturz: zahl(0, 1).optional() }).strict().optional(),
    prompt: z.string().max(4000),
    startkapitalSol: zahl(0.1, 10_000),
    filter: z
      .object({
        maxRugScore: zahl(0, 100),
        keineGefahr: z.boolean(),
        minVolumenUsdM5: zahl(0, 10_000_000),
        minKaeufeM5: zahl(0, 100_000),
        minKaufVerhaeltnis: zahl(0, 100),
        minAlterSek: zahl(0, 7 * 86_400),
        maxAlterSek: zahl(10, 30 * 86_400),
        minMarketCapUsd: zahl(0, 1e10),
        maxMarketCapUsd: zahl(0, 1e10),
        maxDevProzent: zahl(0, 100),
        maxTopHalterProzent: zahl(0, 100),
        minLiquiditaetSol: zahl(0, 1_000_000),
        maxDevTokens24h: zahl(0, 10_000).default(3),
        minEchtzeitKaufVerhaeltnis: zahl(0, 100).default(0),
        // E252: Kurven-Fortschritt (0/100 = aus)
        kurveMinProzent: zahl(0, 100).default(0),
        kurveMaxProzent: zahl(0, 100).default(100),
        // E276 (dex)
        minLiquiditaetUsd: zahl(0, 1e9).optional(),
        maxLiquiditaetUsd: zahl(0, 1e10).optional(),
        minTxH1: zahl(0, 10_000_000).optional(),
        minHistorieMinuten: zahl(0, 55).optional(),
        ruecksetzer60m: z.object({ minProzent: zahl(0, 99), maxProzent: zahl(0, 99.9) }).strict().refine((r) => r.minProzent < r.maxProzent, { message: 'Rücksetzer: Minimum muss kleiner als Maximum sein' }).optional(),
        maxAenderungH1: zahl(-100, 100_000).optional(),
        maxAenderungM5: zahl(-100, 100_000).optional(),
        minAbsAenderungH1: zahl(0, 1000).optional(),
        maxLiqZuMcap: z.object({ grenze: zahl(0.01, 1), unterStunden: zahl(0, 24 * 365) }).strict().optional(),
        // E290: junge Coins – Stil und Höchsteinsatz (Turnier: unter 120 min → full, ≤ 250 $)
        jungeCoins: z.object({ unterMinuten: zahl(1, 30 * 24 * 60).default(120), stil: z.enum(['full', 'split', 'runner']).default('full'), maxUsd: zahl(1, 1_000_000).default(250) }).strict().optional(),
      })
      .strict(),
    regeln: z
      .object({
        minPunkte: zahl(0, 100),
        musterGewicht: zahl(0, 30).default(0),
        // E237: Alarm-Schwellen der Kursvorhersage (wirken nur bei RL-Bots und musterGewicht > 0)
        alarm: z.object({ anstiegProzent: zahl(1, 500), fallProzent: zahl(1, 95) }).strict().default({ anstiegProzent: 15, fallProzent: 10 }),
        // E242: Muster-Schicht (zusätzliche Käufe/Verkäufe nach dem Muster-Modell, Kauf-Sperre bei vorhergesagtem Fall)
        musterSchicht: z.object({ an: z.boolean(), fallProzent: zahl(1, 50) }).strict().default({ an: false, fallProzent: 5 }),
        // E244: Boost/Socials/Smart Money je Bot an- und abhaken
        signale: z
          .object({
            boost: z.boolean(),
            socials: z.boolean(),
            smart: z.boolean(),
            // E277: X-Buzz (nur dex)
            xBuzz: z.object({ an: z.boolean(), minPosts: z.number().int().min(0).max(100_000), minuten: z.number().int().min(5).max(60 * 24 * 7) }).strict().optional(),
          })
          .strict()
          .default({ boost: false, socials: false, smart: false }),
        // E252: Schwarm – andere Bots der Flotte im selben Token
        schwarm: z.object({ an: z.boolean(), minBots: z.number().int().min(1).max(20), minuten: zahl(1, 240), pflicht: z.boolean() }).strict().default({ an: false, minBots: 2, minuten: 10, pflicht: false }),
        // E276 (dex)
        sortierung: z.enum(['trending', 'buzz', 'volumenSpike', 'juengste', 'buzzDip']).optional(),
        topN: z.number().int().min(1).max(50).optional(),
        taktMinuten: z.number().int().min(1).max(24 * 60).optional(),
        // E290: Pflicht je Runde + Last Call (Turnier)
        pflicht: Pflicht.optional(),
      })
      .strict(),
    minSicherheit: zahl(0, 1),
    limits: z
      .object({
        einsatzProTradeSol: zahl(0.01, 1000),
        positionProzent: zahl(0.1, 100),
        maxTagesverlustSol: zahl(0.01, 10_000),
        maxOffen: z.number().int().min(1).max(20),
        maxLlmProTag: z.number().int().min(0).max(2000),
        // E276: Grenzen in US-Dollar (zum SOL-Kurs umgerechnet)
        budgetUsd: zahl(1, 10_000_000).optional(),
        einsatzProTradeUsd: zahl(0.5, 1_000_000).optional(),
        maxTagesverlustUsd: zahl(0.5, 10_000_000).optional(),
        // E290: LLM-Budget je Turnier-Bot und Tag (das Dorf schneidet bei 1 $ ab)
        llmBudgetUsdTag: zahl(0, KRYPTO_TURNIER_LLM_BOT_MAX_USD).optional(),
      })
      .strict(),
    ausstieg: z
      .object({
        takeProfit: TakeProfit,
        stopLossProzent: zahl(1, 99),
        trailingProzent: zahl(0, 99),
        // E276: 0 = aus
        maxHaltMinuten: zahl(0, 30 * 24 * 60),
        // E276 (dex): Ausstiegs-Stil wie im Turnier
        stil: z.enum(['full', 'split', 'runner']).optional(),
        tpVerkaufProzent: zahl(1, 100).optional(),
        runnerTrailProzent: zahl(1, 99).optional(),
        liquiditaetNotausUsd: zahl(0, 1e9).optional(),
        notausEinzelverkaufProzent: zahl(0, 100).default(15),
        // E252: Ausstiege nach Schwankung, Zeit-Stopp
        volatil: z.object({ an: z.boolean(), slFaktor: zahl(0.5, 10), tpFaktor: zahl(0.5, 20) }).strict().default({ an: false, slFaktor: 2, tpFaktor: 3 }),
        zeitStopp: z.object({ minuten: zahl(0, 24 * 60), minPlusProzent: zahl(-50, 500) }).strict().default({ minuten: 0, minPlusProzent: 0 }),
        // E290 (dex): Turnier-Ausstiege
        mindestHaltenBisPflicht: z.boolean().optional(),
        trailAbProzent: zahl(0, 1000).optional(),
        glockeZurRunde: z.boolean().optional(),
      })
      .strict(),
    simulation: z
      .object({
        // unter 300 ms wäre geschönt – so schnell ist der Weg Server → RPC → Block nicht
        verzoegerungMs: zahl(300, 60_000),
        prioritaetSol: zahl(0, 0.1),
        fehlschlagProzent: zahl(0, 90),
        portalGebuehrProzent: zahl(0, 5).default(0.5),
        // E276 (dex)
        gebuehrModell: z.enum(['realistisch', 'flat']).optional(),
        gebuehrProSeiteProzent: zahl(0, 10).optional(),
      })
      .strict(),
    slippageProzent: zahl(1, 50).default(15),
  })
  .strict()
  .refine((e) => e.filter.minAlterSek < e.filter.maxAlterSek, { message: 'Mindestalter muss kleiner als Höchstalter sein' })
  .refine((e) => e.filter.minMarketCapUsd < e.filter.maxMarketCapUsd, { message: 'Mindest-Marktwert muss kleiner als Höchst-Marktwert sein' })
  .refine((e) => e.filter.kurveMinProzent < e.filter.kurveMaxProzent, { message: 'Kurven-Fortschritt: Minimum muss kleiner als Maximum sein' })
  .refine((e) => e.art !== 'prompt' || e.prompt.trim().length >= 10, { message: 'Ein Prompt-Bot braucht eine Strategie in Textform (mindestens 10 Zeichen)' })
  // E276/E278: im Markt dex gibt es Regel- und Turnier-Bots; Turnier-Bots nur dort
  .refine((e) => e.markt !== 'dex' || e.art === 'regeln' || e.art === 'turnier', { message: 'Im Markt dex gibt es nur die Arten „regeln“ und „turnier“' })
  .refine((e) => e.art !== 'turnier' || e.markt === 'dex', { message: 'Turnier-Bots (art „turnier“) handeln nur im Markt dex' })
  .refine((e) => e.art !== 'turnier' || e.prompt.trim().length >= 10, { message: 'Ein Turnier-Bot braucht Persönlichkeit und Strategie im prompt (mindestens 10 Zeichen)' })
  .refine((e) => e.filter.minLiquiditaetUsd == null || e.filter.maxLiquiditaetUsd == null || e.filter.minLiquiditaetUsd < e.filter.maxLiquiditaetUsd, { message: 'Liquidität: Minimum muss kleiner als Maximum sein' });

export function einstellungPruefen(roh: unknown): KryptoEinstellung {
  const e = EinstellungSchema.parse(roh) as KryptoEinstellung;
  // E235: RL-Bots ohne eigene Grenzen bekommen die Standards (der Hafenmeister stellt sie später nach)
  if (e.art === 'rl') e.rl ??= { ...KRYPTO_RL_STANDARD };
  // E252: Lern-Bots ohne eigene Varianten bekommen die Standard-Varianten
  if (e.art === 'bandit') e.bandit ??= JSON.parse(JSON.stringify(KRYPTO_BANDIT_STANDARD)) as typeof KRYPTO_BANDIT_STANDARD;
  return e;
}
