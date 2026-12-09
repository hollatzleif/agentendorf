import { z } from 'zod';
import { KRYPTO_GRUPPE_STANDARD, KRYPTO_PFLICHT_STANDARD, KRYPTO_TURNIER_LLM_BOT_MAX_USD, KRYPTO_TURNIER_LLM_GRUPPE_MAX_USD, KRYPTO_TURNIER_MAX, type KryptoGruppenEinstellung, type KryptoRunden, KRYPTO_BANDIT_STANDARD, KRYPTO_MUSTER_MODELLE, KRYPTO_RL_STANDARD, KRYPTO_STANDARD, KRYPTO_VORLAGEN, type KryptoWerft, type KryptoBacktest, type KryptoBot, type KryptoEinstellung, type KryptoKennzahlen, type KryptoMusterKonsole, type KryptoMusterModellInfo, type KryptoMusterStatus, type KryptoTerminal, type KryptoUebersicht } from '@dorf/shared';
import type { DB } from '../db.js';
import type { Uhr } from '../uhr.js';
import { DorfFehler } from '../fehler.js';
import { mitLlmVerbrauch, type Hafen } from '../krypto-dorf.js';
import { fremdinhaltHuelle } from './leine.js';
import type { HafenWerkzeug } from './leine-hafen.js';
import type { RueckgaengigArt } from './rueckgaengig.js';
import type { WerkzeugAufrufErgebnis, WerkzeugDefinition } from './werkzeuge.js';

/**
 * E231 – Hafen-Werkzeuge für Agenten (Leifs Entscheidung: Paper-Bots direkt mit „Rückgängig“, Not-Aus ja).
 *
 * Erlaubt: Flotte und Bots lesen, Paper-Bots anlegen/ändern/starten/pausieren, Backtests, Not-Aus ziehen, und – nur
 * die EIGENEN Paper-Bots (von einem Agenten angelegt, gemerkt in dorf_stand) – löschen (Hafenmeister, Leifs Wunsch).
 * NIE (fest im Code, es gibt dafür kein Werkzeug): scharf schalten, entschärfen, auszahlen, Wallets/Schlüssel, Leifs Bots
 * löschen, Not-Aus aufheben, Live-Bots ändern oder starten/pausieren.
 * Bot-Einstellungen prüft das Kryptowerk (Zod, strict) – genau wie bei Leifs Klick.
 */

/** So viele EIGENE Regel-/Prompt-Bots dürfen Agenten zugleich haben (Leifs Bots zählen nicht; E237: 10 statt 6) – davon
 * höchstens so viele Prompt-Bots (die kosten je bis 0,50 $/Tag); dazu eine Obergrenze für die ganze Flotte (E237: 20 statt 12) */
export const HAFEN_AGENT_MAX_BOTS = 10;
export const HAFEN_AGENT_MAX_PROMPT = 2;
/** E235: höchstens ein eigener RL-Bot (handelt nach Muster-Modell + RL-Agent, nur Paper) – E237: eigener Platz, zählt NICHT in HAFEN_AGENT_MAX_BOTS */
export const HAFEN_AGENT_MAX_RL = 1;
export const HAFEN_FLOTTE_MAX = 20;
const AGENTENBOTS = 'hafen_agentenbots';
/** E278: Turnier-Bots (Gruppe turnier) haben einen eigenen Platz – sie zählen nicht in die Grenzen oben */
const zaehlt = (b: KryptoBot) => b.gruppe !== 'turnier';

const EINSTELLUNG_BESCHREIBUNG =
  'Teil-Einstellung – nur was vom Standard (anlegen) bzw. vom jetzigen Stand (ändern) abweicht. Felder: name (≤ 40), avatar (ein Emoji), art ("regeln" | "prompt" | "rl"), prompt (Strategie in Worten, ≤ 4000, nur art prompt), startkapitalSol (Paper-Spielgeld, Standard 10), minSicherheit (0–1, Prompt-Bots), regeln: {minPunkte 0–100, musterGewicht 0–30 (so viele Punkte darf der Rat des Muster-Modells beisteuern; 0 = nur anzeigen, Standard; > 0 heißt auch: sieht der aktive Absturz-Erkenner ≥ 70 %, verkauft auch ein Regel-/Prompt-Bot sofort), alarm: {anstiegProzent, fallProzent} (E237, Standard 15/10: Alarm der Kursvorhersage – 🚀 bei erwartetem Anstieg ≥ anstiegProzent in 2 min (oder Pump-Erkenner), 💥 bei erwartetem Fall ≥ fallProzent (oder Absturz-Erkenner); wirkt bei RL-Bots immer, bei Regel-/Prompt-Bots nur mit musterGewicht > 0: 🚀 kauft auch unter minPunkte bzw. ohne LLM-Zustimmung – Rug-/Dev-/Bundle-Sperren, Filter und Risk-Gate gelten weiter; 💥 verkauft eine gehaltene Position sofort, auch live, und kauft nie)}, rl: {minSicherheit 0–1 (Kauf erst ab dieser Wahrscheinlichkeit des Muster-Modells – oder bei Pump-Signal ≥ 0,3), erkunden 0–0,3 (Anteil zufälliger Handlungen zum Lernen), nachschuss true/false (frisches Paper-Spielgeld nach Pleite – zählt nie als Gewinn), maxAbsturz 0–1 (kein Kauf, wenn der Absturz-Erkenner mindestens so viel sieht; Standard 0,35; gehalten ab 0,7 immer sofort raus)} – nur art rl, RL-Bots handeln nur Paper, filter: {maxRugScore, keineGefahr, minVolumenUsdM5, minKaeufeM5, minKaufVerhaeltnis, minAlterSek, maxAlterSek, minMarketCapUsd, maxMarketCapUsd, maxDevProzent, maxDevTokens24h (andere Tokens desselben Erstellers in 24 h), minEchtzeitKaufVerhaeltnis (Käufe÷Verkäufe der letzten 60 s aus dem Echtzeit-Strom, 0 = aus), maxTopHalterProzent, minLiquiditaetSol}, limits: {einsatzProTradeSol, positionProzent, maxTagesverlustSol, maxOffen, maxLlmProTag}, ausstieg: {takeProfit: [{beiProzent, verkaufProzent}] (ersetzt die ganze Liste), stopLossProzent, trailingProzent, maxHaltMinuten, notausEinzelverkaufProzent (sofort raus, wenn EIN Verkauf die Liquidität um so viel % senkt, 0 = aus)}, simulation: {verzoegerungMs ≥ 300, prioritaetSol, fehlschlagProzent, portalGebuehrProzent}, slippageProzent. Unterobjekte werden Feld für Feld zusammengeführt. ' +
  'E252 Werft-Bausteine (für Regel-, Prompt- und Lern-Bots; verschachtelte Objekte immer vollständig angeben): filter.kurveMinProzent/kurveMaxProzent (Füllstand der Bonding Curve 0–100 %, nur Tokens dazwischen; 0/100 = aus – z. B. 60/95 für Tokens kurz vor dem Abschluss), regeln.schwarm: {an, minBots 1–20, minuten 1–240, pflicht} (je ANDERER Bot der Flotte, der den Token in den letzten minuten gekauft hat, +10 Punkte bis 30; pflicht = kein Kauf darunter), ausstieg.volatil: {an, slFaktor 0,5–10, tpFaktor 0,5–20} (Stopp und Trailing = slFaktor × Schwankung der letzten 2 min, erste Take-Profit-Stufe bei tpFaktor × Schwankung, beim Kauf festgehalten), ausstieg.zeitStopp: {minuten (0 = aus), minPlusProzent} (raus, wenn nach so vielen Minuten das Plus darunter liegt). ' +
  'art "bandit" = Lern-Bot: bandit: {arme: [{name (eindeutig, ≤ 24), minPunkte, takeProfit: [{beiProzent, verkaufProzent}], stopLossProzent, trailingProzent, maxHaltMinuten}] (2–10 Varianten), vorwissen 1–20 (Standard 3)} – zieht je Kandidat per Thompson Sampling eine Variante, kauft ab deren minPunkte mit deren Ausstiegen und lernt aus jedem geschlossenen Trade die Rendite nach Gebühren (gute Varianten werden öfter gezogen). Ohne bandit gelten 6 Standard-Varianten. Statt alles selbst zu bauen: hafen_bot_anlegen mit vorlage (siehe hafen_vorlagen). ' +
  'E276 Markt dex (markt: "pumpfun" Standard | "dex"): Solana-DEX-Pools (PumpSwap, Raydium, Meteora, Orca) über DexScreener/GeckoTerminal, Kurse jede Minute in US-Dollar; im Markt dex nur art "regeln" oder "turnier"; Pump.fun-Filter (Rug, Dev, Kurve …) gelten dort nicht, minAlterSek/maxAlterSek = Alter des Pools (bis 30 Tage). Felder (alle optional, fehlend = aus): filter.minLiquiditaetUsd/maxLiquiditaetUsd (Pool-Liquidität in $, max = Gebühren-Bremse), filter.minTxH1 (Trades in 1 h), filter.minHistorieMinuten (so lange selbst beobachtet), filter.ruecksetzer60m: {minProzent, maxProzent} (nur kaufen, wenn der Kurs so viel unter dem 60-min-Hoch liegt, z. B. 8/30), filter.maxAenderungH1/maxAenderungM5 (nicht hinterherlaufen: Kursänderung in % darunter), filter.minAbsAenderungH1 (|Änderung 1 h| mindestens), filter.maxLiqZuMcap: {grenze 0–1, unterStunden} (Rug-Filter für junge Pools: Liquidität ÷ Marktwert darunter); regeln.sortierung: "trending" (Boost-Top/GeckoTerminal-Trending, dann Dip −5…−20 % in 1 h, dann Volumen) | "buzz" (meiste X-Posts) | "volumenSpike" (Volumen 5 min × 12 ÷ Volumen 1 h) | "juengste" | "buzzDip" (≥ 5 X-Posts und 8–30 % unter dem 60-min-Hoch), regeln.topN (so viele Kandidaten in den Brief, Standard 3), regeln.taktMinuten (nur alle N Minuten ein Einstieg, Ausstiege jede Minute), regeln.signale.xBuzz: {an, minPosts, minuten} (X-Posts zur Mint/zum Cashtag; ohne X-Schlüssel oder nach dem Tagesdeckel bleibt der Bot in Cash); limits.budgetUsd (Startkapital in $, wird zum SOL-Kurs umgerechnet), limits.einsatzProTradeUsd, limits.maxTagesverlustUsd; ausstieg.stil: "full" (alles bei TP) | "split" (tpVerkaufProzent, Standard 50 %, verkaufen, Rest-Stopp auf Einstand, dann Trailing) | "runner" (Standard 25 %), ausstieg.tpVerkaufProzent, ausstieg.runnerTrailProzent (Trailing vom Hoch für den Rest, Standard 15), ausstieg.liquiditaetNotausUsd (sofort raus unter dieser Liquidität), ausstieg.maxHaltMinuten 0 = keine Zeitgrenze; TP = takeProfit[0].beiProzent; simulation.gebuehrModell: "realistisch" (Pool-Gebühr, Preiseinfluss, Netzgebühr, Verzögerung, Fehlschläge) | "flat" (nur simulation.gebuehrProSeiteProzent je Kauf/Verkauf, keine Slippage – Turnier-Regeln). ' +
  'Beispiel Starter (trending-list-follower): {"markt":"dex","name":"trending-list-follower","filter":{"minAlterSek":0,"maxAlterSek":2592000,"minLiquiditaetUsd":20000,"maxLiquiditaetUsd":150000},"regeln":{"sortierung":"trending","topN":3},"limits":{"budgetUsd":1000,"einsatzProTradeUsd":100,"positionProzent":100,"maxOffen":3},"ausstieg":{"takeProfit":[{"beiProzent":8,"verkaufProzent":50}],"stopLossProzent":20,"stil":"split","runnerTrailProzent":15,"maxHaltMinuten":0},"simulation":{"gebuehrModell":"flat","gebuehrProSeiteProzent":0.5}}. ' +
  'E278 art "turnier" (nur markt dex, prompt = Persönlichkeit + Strategie wie im Turnier, ≥ 10 Zeichen): der Code filtert und sortiert, ein LLM wählt aus den Top-N wie diese Persönlichkeit (höchstens 0,10 $ je Bot und Tag, Tagesdeckel für alle) – ist ein Deckel erreicht, kauft die Regel Platz 1. ' +
  `E290 Turnier-Regeln wie in „Grok Arena 3“ (alle optional, ohne sie verhält sich ein Bot wie bisher): regeln.pflicht: {an, rundeMinuten 5–1440 (${KRYPTO_PFLICHT_STANDARD.rundeMinuten}), minUsd (${KRYPTO_PFLICHT_STANDARD.minUsd}), minDollarMinuten (${KRYPTO_PFLICHT_STANDARD.minDollarMinuten}), lastCallAbMin (${KRYPTO_PFLICHT_STANDARD.lastCallAbMin}), lastCallBisMin (${KRYPTO_PFLICHT_STANDARD.lastCallBisMin})} – Runden sind volle Vielfache ab 00:00 UTC; qualifizierend ist ein Kauf in der Runde mit ≥ minUsd Kosten, der ≥ minDollarMinuten (offene Kosten × Minuten) gehalten wird; ist das bis Rundenende nicht mehr erreichbar, kauft der Bot zwischen lastCallAbMin und lastCallBisMin per „Last Call“ (höchstens alle 8 min, unabhängig von taktMinuten) den besten Kandidaten seiner Sortierung, der nur die harten Sperren besteht (Rug: maxLiqZuMcap, Liquidität min/max, Chase: maxAenderungH1/M5, Messer: ruecksetzer60m.maxProzent, frischer Kurs) – minPunkte, LLM und weiche Signale (X-Buzz, Socials) gelten dabei nicht; Einsatz = normaler Einsatz, mindestens minUsd; kein Kandidat → Entscheidungslog „pflicht verfehlt: <Grund>“. ausstieg.mindestHaltenBisPflicht true/false (Take-Profit und Haltedauer erst nach erfüllter Pflicht; Stop-Loss, Trailing und Liquiditäts-Notaus immer), ausstieg.trailAbProzent 0–1000 (Trailing erst scharf, wenn das Hoch so viel % über dem Einstieg lag; Turnier 10), ausstieg.glockeZurRunde true/false (offene Positionen zum Ende ihrer Runde verkaufen statt nach maxHaltMinuten), filter.jungeCoins: {unterMinuten (120), stil "full"|"split"|"runner" ("full"), maxUsd (250)} (Pools jünger als unterMinuten: Ausstiegs-Stil erzwungen, Einsatz höchstens maxUsd), limits.llmBudgetUsdTag 0–${KRYPTO_TURNIER_LLM_BOT_MAX_USD} (LLM-Budget je Turnier-Bot und Tag statt 0,10 $; danach entscheidet die Regel). Crowd-Cap und Gesamtdeckel der Gruppe: hafen_gruppe_einstellen.`;

export const HAFEN_DEFINITIONEN: Record<HafenWerkzeug, Omit<WerkzeugDefinition, 'name'> & { name: HafenWerkzeug }> = {
  hafen_uebersicht: {
    name: 'hafen_uebersicht',
    description:
      'Die Flotte im Hafen (Krypto-Bots für Pump.fun und Solana-DEX): jeder Bot mit Kennung, Art, Markt, Gruppe, Modus (paper/LIVE), Status und Kennzahlen NACH Gebühren (Gewinn, Trefferquote, max. Drawdown, Trades, Umsatz, Gebühren, heute), dazu Not-Aus, Datenlage, Markt dex und X-Buzz. Bots einer Gruppe (z. B. turnier) stehen als Rangliste nach Gewinn. Nur lesen.',
    input_schema: { type: 'object', properties: {}, required: [], additionalProperties: false },
  },
  hafen_bot_lesen: {
    name: 'hafen_bot_lesen',
    description:
      'Ein Bot genau: alle Einstellungen (Filter, Regeln/Prompt, Limits, Ausstieg, Simulation), Kennzahlen, offene Positionen, die letzten Trades (mit Grund, Gebühr, Slippage, Gewinn) und Entscheidungen (buy/hold/block mit Grund). Zum Auswerten, WARUM ein Bot gewinnt oder verliert. Token-Namen und Gründe stammen teils von außen (Fremdinhalt).',
    input_schema: {
      type: 'object',
      properties: {
        bot: { type: 'string', description: 'Kennung (UUID) oder genauer Name des Bots' },
        anzahl: { type: 'integer', minimum: 1, maximum: 60, description: 'Wie viele Trades/Entscheidungen (Standard 25)' },
      },
      required: ['bot'],
      additionalProperties: false,
    },
  },
  hafen_vorlagen: {
    name: 'hafen_vorlagen',
    description:
      'E252: Die Vorlagen der Werft (Abschluss-Jäger, Schwarm-Folger, Volatil-Momentum, Bandit-Lerner …) mit Idee und den wichtigsten Einstellungen – Grundlage für hafen_bot_anlegen {vorlage, einstellung}. Dazu die 6 Standard-Varianten des Lern-Bots. Nur lesen.',
    input_schema: { type: 'object', properties: {}, required: [], additionalProperties: false },
  },
  hafen_lernbot: {
    name: 'hafen_lernbot',
    description:
      'E252: Lern-Bot (art "bandit") – aktion "lesen": je Variante Trades, mittlere Rendite nach Gebühren, Unsicherheit, Ziehungen und Wahrscheinlichkeit, die beste zu sein; "vortrainieren": Backtest über die Aufzeichnungen (optional stunden) mit denselben Varianten – der Lernstand wird danach in den Bot übernommen (ersetzt den bisherigen; Ergebnis mit hafen_backtest {id}); "zuruecksetzen": Lernstand löschen, er lernt von vorn (nicht zurücknehmbar – z. B. nach geänderten Varianten). Nur Paper-Bots.',
    input_schema: {
      type: 'object',
      properties: {
        bot: { type: 'string', description: 'Kennung oder Name eines Lern-Bots' },
        aktion: { type: 'string', enum: ['lesen', 'vortrainieren', 'zuruecksetzen'] },
        stunden: { type: 'number', description: 'nur vortrainieren: Zeitraum in Stunden zurück (0,2–720; Standard alle Aufzeichnungen)' },
      },
      required: ['bot', 'aktion'],
      additionalProperties: false,
    },
  },
  hafen_bot_anlegen: {
    name: 'hafen_bot_anlegen',
    description: `Neuen Bot anlegen – optional aus einer Vorlage (vorlage: Schlüssel aus hafen_vorlagen, einstellung legt sich darüber) – IMMER im Paper Trading (Spielgeld, echte Marktdaten, Gebühren/Slippage/Verzögerung simuliert). Er läuft sofort (starten: false = pausiert). Leif bekommt „Rückgängig“. Prompt-Bots kosten LLM-Geld (höchstens 0,50 $ je Bot und Tag). Agenten haben höchstens ${HAFEN_AGENT_MAX_BOTS} eigene Regel-/Prompt-Bots, davon höchstens ${HAFEN_AGENT_MAX_PROMPT} Prompt-Bots, dazu einen eigenen Platz für ${HAFEN_AGENT_MAX_RL} RL-Bot (art "rl": handelt nach Muster-Modell + RL-Agent, zählt nicht zu den ${HAFEN_AGENT_MAX_BOTS}). Die ganze Flotte hat höchstens ${HAFEN_FLOTTE_MAX} Bots.`,
    input_schema: {
      type: 'object',
      properties: {
        einstellung: { type: 'object', description: EINSTELLUNG_BESCHREIBUNG },
        vorlage: { type: 'string', description: `E252: Vorlage als Grundlage (${KRYPTO_VORLAGEN.map((v) => v.schluessel).join(', ')})` },
        starten: { type: 'boolean', description: 'Sofort laufen lassen (Standard: ja)' },
      },
      required: [],
      additionalProperties: false,
    },
  },
  hafen_bot_aendern: {
    name: 'hafen_bot_aendern',
    description:
      'Einstellungen eines PAPER-Bots ändern (Live-Bots nie – die ändert nur Leif). Das Startkapital lässt sich nach dem ersten Trade nicht mehr ändern. Leif bekommt „Rückgängig“ (alte Einstellung zurück). Tipp: Für einen sauberen Vergleich lieber einen zweiten Bot anlegen als einen laufenden umbauen.',
    input_schema: {
      type: 'object',
      properties: {
        bot: { type: 'string', description: 'Kennung (UUID) oder genauer Name' },
        einstellung: { type: 'object', description: EINSTELLUNG_BESCHREIBUNG },
      },
      required: ['bot', 'einstellung'],
      additionalProperties: false,
    },
  },
  hafen_bots_anlegen: {
    name: 'hafen_bots_anlegen',
    description: `E278: Viele PAPER-Bots auf einmal in einer Gruppe anlegen (gruppe "turnier": höchstens ${KRYPTO_TURNIER_MAX} Bots, nur markt "dex", nie live, zählen NICHT in die Grenzen von hafen_bot_anlegen). Je Eintrag eine Teil-Einstellung (über den Standard gelegt, siehe hafen_bot_anlegen) – für Turnier-Kopien art "turnier" mit prompt = Persönlichkeit + Strategie, oder art "regeln". Ein fehlerhafter Eintrag hält die anderen nicht auf (Ergebnis je Eintrag). Leif bekommt EIN „Rückgängig“ für alle.`,
    input_schema: {
      type: 'object',
      properties: {
        gruppe: { type: 'string', enum: ['turnier'], description: 'Gruppe der Bots' },
        bots: {
          type: 'array',
          minItems: 1,
          maxItems: 50,
          items: { type: 'object', properties: { einstellung: { type: 'object', description: 'Teil-Einstellung (wie bei hafen_bot_anlegen; markt "dex" wird gesetzt)' }, starten: { type: 'boolean', description: 'sofort laufen (Standard ja)' } }, required: ['einstellung'], additionalProperties: false },
        },
      },
      required: ['gruppe', 'bots'],
      additionalProperties: false,
    },
  },
  hafen_gruppe_status: {
    name: 'hafen_gruppe_status',
    description: 'E278: Alle Bots einer Gruppe (z. B. turnier) laufen lassen oder pausieren (pausiert kauft nichts Neues, offene Positionen laufen nach ihren Ausstiegen weiter).',
    input_schema: {
      type: 'object',
      properties: { gruppe: { type: 'string', enum: ['turnier'] }, status: { type: 'string', enum: ['laeuft', 'pausiert'] } },
      required: ['gruppe', 'status'],
      additionalProperties: false,
    },
  },
  hafen_gruppe_einstellen: {
    name: 'hafen_gruppe_einstellen',
    description: `E290: Einstellungen einer Gruppe (gruppe "turnier") ändern – nur die Felder, die sich ändern (verschachtelt zusammengeführt, streng geprüft), Leif bekommt „Rückgängig“. Ohne einstellung: nur lesen. Felder: rundeMinuten 5–1440 (Runde für Crowd-Cap und Rangliste, Standard ${KRYPTO_GRUPPE_STANDARD.rundeMinuten}; die Pflicht eines Bots nimmt seine eigene rundeMinuten), crowd: {an, maxBotsJeCoin 1–50 (Standard ${KRYPTO_GRUPPE_STANDARD.crowd.maxBotsJeCoin}: so viele verschiedene Bots der Gruppe dürfen je Coin und Runde kaufen), maxUsdJeCoin 10–1 000 000 (Standard ${KRYPTO_GRUPPE_STANDARD.crowd.maxUsdJeCoin}: offene Kosten je Coin über alle Bots der Gruppe; ein Kauf wird auf den Rest gekürzt, unter 10 $ gesperrt), ueberlauf: {maxBots 0 oder ≥ maxBotsJeCoin (Standard ${KRYPTO_GRUPPE_STANDARD.crowd.ueberlauf.maxBots}), maxUsd (Standard ${KRYPTO_GRUPPE_STANDARD.crowd.ueberlauf.maxUsd})} (ein Bot, dessen Pflicht in der Runde noch offen ist, darf als weiterer Bot bis maxBots mit höchstens maxUsd rein)}, llmTagUsd 0–${KRYPTO_TURNIER_LLM_GRUPPE_MAX_USD} (Gesamtdeckel LLM je Tag für alle Turnier-Bots, Standard ${KRYPTO_GRUPPE_STANDARD.llmTagUsd}; der Verbrauch steht in hafen_uebersicht).`,
    input_schema: {
      type: 'object',
      properties: { gruppe: { type: 'string', enum: ['turnier'] }, einstellung: { type: 'object', description: 'Teil der Gruppen-Einstellung, z. B. {"crowd":{"maxBotsJeCoin":4}} oder {"llmTagUsd":8}' } },
      required: ['gruppe'],
      additionalProperties: false,
    },
  },
  hafen_bot_status: {
    name: 'hafen_bot_status',
    description: 'Einen PAPER-Bot laufen lassen oder pausieren (pausiert kauft er nichts Neues; offene Positionen verkauft er weiter nach Ausstiegsregeln). Live-Bots nur Leif.',
    input_schema: {
      type: 'object',
      properties: { bot: { type: 'string', description: 'Kennung oder Name' }, status: { type: 'string', enum: ['laeuft', 'pausiert'] } },
      required: ['bot', 'status'],
      additionalProperties: false,
    },
  },
  hafen_backtest: {
    name: 'hafen_backtest',
    description:
      'Backtest einer REGEL- oder LERN-Strategie (art regeln/bandit) über die aufgezeichneten Marktdaten (dieselbe Maschine wie Paper; Prompt-Bots gehen nicht; Lern-Bots zeigen danach den Lernstand je Variante). Starten: bot (dessen Einstellung) und/oder einstellung (Teil-Einstellung, wird darüber gelegt), optional stunden (wie weit zurück). Ergebnis abfragen: nur id angeben (Backtests dauern Sekunden bis Minuten). Ohne alles: Liste der letzten Backtests und Datenbereich.',
    input_schema: {
      type: 'object',
      properties: {
        id: { type: 'string', description: 'Kennung eines gestarteten Backtests (nur zum Abfragen)' },
        bot: { type: 'string', description: 'Kennung oder Name eines Bots als Grundlage' },
        einstellung: { type: 'object', description: EINSTELLUNG_BESCHREIBUNG },
        stunden: { type: 'number', description: 'Zeitraum in Stunden ab heute zurück (0,2–720; Standard: alle Aufzeichnungen)' },
      },
      required: [],
      additionalProperties: false,
    },
  },
  hafen_bot_loeschen: {
    name: 'hafen_bot_loeschen',
    description: `Einen EIGENEN Paper-Bot löschen – nur Bots, die ein Agent angelegt hat (in hafen_uebersicht mit „🤖 Agent“ markiert), nie Leifs Bots, nie Live-Bots. Trades und Kurve sind danach weg: vorher das Wichtigste ins Logbuch schreiben. Nicht zurücknehmbar. Bots der Gruppe turnier (E278) gehören nicht zu deiner Flotte und zählen nicht in deine Grenzen – löschen nur, wenn Leif es für das Turnier will (dann turnier: true).`,
    input_schema: { type: 'object', properties: { bot: { type: 'string', description: 'Kennung oder Name' }, grund: { type: 'string', description: 'Ein Satz: warum (≤ 200)' }, turnier: { type: 'boolean', description: 'true = auch einen Bot der Gruppe turnier löschen (nur auf Leifs Wunsch)' } }, required: ['bot', 'grund'], additionalProperties: false },
  },
  hafen_muster: {
    name: 'hafen_muster',
    description:
      'Das Muster-Modell im Hafen (E235/E236): mehrere Modelle aus denselben Echtzeit-Tick-Merkmalen – Grundsignal (erst +Ziel, bevor −Stop), 🚀 Pump- und 💥 Absturz-Erkenner (2 min), Ausblick Hoch/Tief in 1 und 5 min (%), Früh-Modelle für Tokens ≤ 90 s, 📈 Kursvorhersage (E237: Kursänderung in % nach 5 s … 5 min, verpasster Absturz zählt 3× – bewusst vorsichtig; daraus der 🚀/💥-Alarm); jedes eigens ehrlich getestet und nur aktiv, wenn klar besser als Raten bzw. als der Median. Dazu ein RL-Agent, der mit allen aktiven Signalen im Zeitraffer über die Aufzeichnungen übt. Ohne Eingabe: Stand als Text – je Modell aktiv/nicht aktiv mit Gründen, Test-AUC (0,5 = Raten) bzw. Fehler vs. Median (Kursvorhersage: vs. Konstante, Richtung, Alarm-Treffer), Präzision vs. Basisrate, wichtigste Merkmale, Zeitraffer, Datenlage, letztes/nächstes Training, Bericht. Mit {"training": true}: startet sofort ein Training (dauert Minuten; läuft schon eines, passiert nichts). Mit {"konsole": true} (E238): die letzten ~80 Zeilen der Trainings-Konsole des letzten Laufs – was das Training gemacht hat und WARUM: Daten, Trennzeit, je Modell Test und Entscheidung („aktiv, weil …“, „nicht aktiv, weil …“, „ersetzt v3 …“, „behält v3 …“), RL mit Beispiel-Trades und Q-Werten. Nur lesen bzw. Training anstoßen.',
    input_schema: {
      type: 'object',
      properties: {
        training: { type: 'boolean', description: 'true = jetzt ein Training starten' },
        konsole: { type: 'boolean', description: 'true = die letzten Zeilen der Trainings-Konsole (warum Modelle aktiv wurden oder nicht)' },
      },
      required: [],
      additionalProperties: false,
    },
  },
  hafen_notaus: {
    name: 'hafen_notaus',
    description:
      'NOT-AUS für den ganzen Hafen: alle Bots stoppen sofort, offene Positionen werden verkauft (bei Live-Bots echt). Nur, wenn etwas schiefläuft – z. B. ein Live-Bot verliert schnell, Daten sind kaputt, oder Leif sagt es. Leif bekommt sofort eine Meldung (App + Telegram) und kann den Not-Aus mit „Rückgängig“ aufheben; du selbst kannst ihn nicht aufheben.',
    input_schema: { type: 'object', properties: { grund: { type: 'string', description: 'Warum (ein Satz, ≤ 200 Zeichen)' } }, required: ['grund'], additionalProperties: false },
  },
};

export interface HafenUmgebung {
  hafen?: Hafen;
  db: DB;
  /** E290: für den LLM-Verbrauch der Gruppe (Wiener Tag) */
  uhr?: Uhr;
  log(werkzeug: string, eingabe: unknown, ergebnis: string, erlaubt: boolean, pfad?: string, art?: string): void;
  fremd(): void;
  merken(art: RueckgaengigArt, titel: string, daten: unknown, leise?: boolean): Promise<void>;
}

const Teil = z.record(z.string(), z.unknown());
const UNTER = ['filter', 'regeln', 'limits', 'ausstieg', 'simulation', 'rl', 'bandit'] as const;

/** Teil-Einstellung über eine vollständige legen – Unterobjekte Feld für Feld, takeProfit als ganze Liste */
export function einstellungZusammenfuehren(basis: KryptoEinstellung, teil: Record<string, unknown>): Record<string, unknown> {
  const e: Record<string, unknown> = { ...structuredClone(basis), ...teil };
  for (const k of UNTER) {
    const t = teil[k];
    if (t && typeof t === 'object' && !Array.isArray(t)) e[k] = { ...(basis[k] as object), ...(t as object) };
  }
  return e;
}

const sol = (x: number) => `${x >= 0 ? '' : '−'}${Math.abs(x).toFixed(3)} SOL`;
const pz = (x: number) => `${x >= 0 ? '+' : '−'}${Math.abs(x).toFixed(1)} %`;

function kennzahlenText(k: KryptoKennzahlen) {
  const tq = k.trefferquote == null ? '–' : `${Math.round(k.trefferquote * 100)} %`;
  const nachschuss = k.nachschussSol ? ` · Nachschuss ${k.nachschussSol.toFixed(3)} SOL in ${k.nachschuesse ?? 1} Schüben – zählt nicht als Gewinn` : '';
  return `Kapital ${k.kapitalSol.toFixed(3)} SOL (Start ${k.startSol}${nachschuss}) · Gewinn nach Gebühren ${sol(k.gewinnSol)} (${pz(k.gewinnProzent)}) · heute ${sol(k.heuteSol)} · ${k.trades} Trades (${k.gewonnen} gewonnen, ${k.verloren} verloren, Treffer ${tq}) · max. Drawdown ${k.maxDrawdownProzent.toFixed(1)} % · offen ${k.offen} · Umsatz ${k.umsatzSol.toFixed(2)} SOL · Gebühren ${k.gebuehrenSol.toFixed(4)} SOL (Pump ${k.gebuehrenArt.pumpSol.toFixed(4)}, PumpPortal ${k.gebuehrenArt.portalSol.toFixed(4)}, Netz ${k.gebuehrenArt.netzSol.toFixed(4)}) · geblockte Rugs ${k.geblockteRugs}${tageText(k)}`;
}

/** E234: Ergebnis je Tag – ein guter Tag ist Glück, mehrere Tage im Plus sind ein Muster */
function tageText(k: KryptoKennzahlen) {
  if (!k.tage?.length) return '';
  const plus = k.tage.filter((x) => x.gewinnSol > 0).length;
  return ` · Tage im Plus ${plus}/${k.tage.length} (${k.tage.map((x) => `${x.tag.slice(5)} ${sol(x.gewinnSol)}/${x.trades}T`).join(', ')})`;
}

/** Kennungen der Bots, die Agenten angelegt haben (nur die dürfen sie löschen) */
export function agentenBots(db: DB): string[] {
  const z = db.prepare('SELECT wert FROM dorf_stand WHERE schluessel = ?').get(AGENTENBOTS) as { wert: string } | undefined;
  try {
    const l = JSON.parse(z?.wert ?? '[]') as unknown;
    return Array.isArray(l) ? l.filter((x): x is string => typeof x === 'string') : [];
  } catch {
    return [];
  }
}
function agentenBotsSetzen(db: DB, ids: string[]) {
  db.prepare('INSERT INTO dorf_stand (schluessel, wert) VALUES (?, ?) ON CONFLICT(schluessel) DO UPDATE SET wert = excluded.wert').run(AGENTENBOTS, JSON.stringify([...new Set(ids)].slice(-200)));
}

function botZeile(b: KryptoBot, eigene: string[] = []) {
  const e = b.einstellung;
  const modus = b.modus === 'live' ? `LIVE (Budget ${b.live?.budgetSol ?? '?'} SOL)` : 'paper';
  return `- ${e.avatar} ${e.name} · ${b.id} · ${artText(e.art)}${e.markt === 'dex' ? ' · dex' : ''}${b.gruppe ? ` · Gruppe ${b.gruppe}` : ''} · ${modus} · ${b.status}${eigene.includes(b.id) ? ' · 🤖 Agent' : ' · Leifs Bot'} · seit ${b.abschnittSeit.slice(0, 16).replace('T', ' ')} UTC\n  ${kennzahlenText(b.kennzahlen)}`;
}

/** E290: Runden-Bilanz wie im Turnier – Netto je Runde, Runden im Plus, Pflicht erfüllt x/y, laufende Runde */
export function rundenText(r: KryptoRunden) {
  const a = r.aktuell;
  const jetzt = `jetzt Minute ${a.minute}: ${a.erfuellt ? 'Pflicht ✓' : a.aufKurs ? `Pflicht auf Kurs (${a.dollarMinuten} $·min)` : `Pflicht offen (${a.dollarMinuten} $·min)`}${a.lastCalls ? ` · ${a.lastCalls} Last Call${a.lastCalls > 1 ? 's' : ''}` : ''}`;
  if (!r.anzahl) return `Runden (${r.rundeMinuten} min): noch keine abgeschlossen · ${jetzt}`;
  return `Runden (${r.rundeMinuten} min): Netto je Runde ${usd(r.nettoUsdJeRunde ?? 0)} · ${r.imPlus}/${r.anzahl} im Plus · Pflicht erfüllt ${r.pflichtErfuellt}/${r.anzahl} · ${jetzt}`;
}

/** E278/E290: Rangliste einer Gruppe – mit Runden nach Netto je Runde (wie im Turnier), sonst nach Gewinn (nach Gebühren) */
function gruppeText(g: string, bots: KryptoBot[], ge?: KryptoGruppenEinstellung & { llmHeuteUsd?: number; llmJeBotUsd?: Record<string, number> }): string[] {
  const netto = (b: KryptoBot) => b.kennzahlen.runden?.nettoUsdJeRunde ?? null;
  const mitRunden = bots.some((b) => b.kennzahlen.runden);
  const r = [...bots].sort((a, b) => (mitRunden ? (netto(b) ?? -Infinity) - (netto(a) ?? -Infinity) : 0) || b.kennzahlen.gewinnSol - a.kennzahlen.gewinnSol);
  const laufen = r.filter((b) => b.status === 'laeuft').length;
  const summe = r.reduce((x, b) => x + b.kennzahlen.gewinnSol, 0);
  const kopfGe = ge
    ? ` · Crowd-Cap ${ge.crowd.an ? `${ge.crowd.maxBotsJeCoin} Bots/${ge.crowd.maxUsdJeCoin} $ je Coin und Runde (Überlauf bis ${ge.crowd.ueberlauf.maxBots} Bots à ${ge.crowd.ueberlauf.maxUsd} $)` : 'aus'} · LLM heute ${usd(ge.llmHeuteUsd ?? 0)} von ${usd(ge.llmTagUsd)}`
    : '';
  return [
    `Gruppe ${g}: ${r.length} Bots (${laufen} laufen) · zusammen ${sol(summe)} nach Gebühren${kopfGe} – Rangliste${mitRunden ? ' (Netto je Runde)' : ''}:`,
    ...r.map((b, i) => {
      const k = b.kennzahlen;
      const llm = ge?.llmJeBotUsd ? ` · LLM ${usd(ge.llmJeBotUsd[b.id] ?? 0)}/${usd(b.einstellung.limits.llmBudgetUsdTag ?? 0.1)}` : '';
      const rd = k.runden ? `\n   ${rundenText(k.runden)}` : '';
      return `${i + 1}. ${b.einstellung.avatar} ${b.einstellung.name} · ${b.id} · ${b.status} · ${sol(k.gewinnSol)} (${pz(k.gewinnProzent)}) · ${k.trades} Trades · Treffer ${k.trefferquote == null ? "–" : `${Math.round(k.trefferquote * 100)} %`} · offen ${k.offen}${llm}${rd}`;
    }),
  ];
}

const usd = (x: number) => `${x.toFixed(2).replace('.', ',')} $`;

function artText(art: KryptoEinstellung['art']) {
  return art === 'prompt' ? 'Prompt' : art === 'rl' ? 'RL (Muster-Modell)' : art === 'bandit' ? 'Lern-Bot (Bandit)' : art === 'turnier' ? 'Turnier (Brief → LLM)' : 'Regeln';
}

/** E252: Lernstand eines Lern-Bots als Text */
function lernstandText(b: NonNullable<KryptoWerft['bandit']>) {
  const kopf = `Lernstand: ${b.trades} geschlossene Trades, Vorwissen ${b.vorwissen} (Rendite je Trade nach Gebühren, Mittel zur 0 gezogen):`;
  const zeilen = [...b.arme]
    .sort((x, y) => y.besteWahrscheinlichkeit - x.besteWahrscheinlichkeit)
    .map((a) => `- ${a.name} (ab ${a.minPunkte} Punkten · ${a.profil}): ${a.n} Trades · Mittel ${pz(a.mittelProzent)} ± ${a.streuungProzent.toFixed(1)} · ${a.ziehungen} Käufe · P(beste) ${Math.round(a.besteWahrscheinlichkeit * 100)} %`);
  return [kopf, ...zeilen].join('\n');
}

const z3 = (x: number) => x.toFixed(3).replace('.', ',');
const ort = (iso: string | null) => (iso ? `${iso.slice(0, 16).replace('T', ' ')} UTC` : '–');

const pzEins = (x: number) => `${(Math.round(x * 10) / 10).toString().replace('.', ',')}`;

/** E236: je Modell eine Zeile – aktiv oder nicht (mit Gründen), Test gegen Raten bzw. gegen den Median */
function modelleText(modelle: KryptoMusterModellInfo[]) {
  const zeilen = ['Modelle (je eigens getestet, nur aktive geben Rat):'];
  if (modelle.some((m) => m.schluessel.startsWith('verlauf')))
    zeilen.push('(📈 Kursvorhersage: verpasster Absturz zählt 3× – bewusst vorsichtig; Alarm t/n = Treffer/ausgelöst im Test)');
  const sortiert = [...modelle].sort((a, b) => KRYPTO_MUSTER_MODELLE.findIndex((x) => x.schluessel === a.schluessel) - KRYPTO_MUSTER_MODELLE.findIndex((x) => x.schluessel === b.schluessel));
  for (const mo of sortiert) {
    const def = KRYPTO_MUSTER_MODELLE.find((x) => x.schluessel === mo.schluessel);
    const name = def?.name ?? mo.schluessel;
    const t = mo.test;
    const teile: string[] = [];
    if (mo.schluessel.startsWith('verlauf')) {
      // E237: Kursvorhersage – Fehler gegen die beste Konstante (asymmetrischer Verlust), Richtung, Alarm-Treffer
      const alarm = (a: { n: number; treffer: number } | null | undefined) => (a ? `${a.treffer}/${a.n}` : '–');
      const k: string[] = [];
      if (t.fehler != null) k.push(`Fehler ±${pzEins(t.fehler)} %-Punkte vs. Konstante ±${t.fehlerBasis == null ? '–' : pzEins(t.fehlerBasis)}`);
      if (t.richtung != null) k.push(`Richtung ${Math.round(t.richtung * 100)} %`);
      if (t.alarmAnstieg !== undefined || t.alarmFall !== undefined) k.push(`Alarm 🚀 ${alarm(t.alarmAnstieg)}, 💥 ${alarm(t.alarmFall)}`);
      if (k.length) teile.push(k.join(', '));
    } else if (def?.art === 'wert' || (t.auc == null && t.fehler != null)) {
      if (t.fehler != null) teile.push(`Fehler ±${pzEins(t.fehler)} %-Punkte vs. Median ±${t.fehlerBasis == null ? '–' : pzEins(t.fehlerBasis)}`);
    } else if (t.auc != null) {
      teile.push(`AUC ${z3(t.auc)} vs. 0,5 (Raten)${t.aucUntergrenze != null ? `, Untergrenze ${z3(t.aucUntergrenze)}` : ''}`);
      if (t.praezision != null && t.basis != null) teile.push(`Präzision ${Math.round(t.praezision * 100)} % vs. Basisrate ${Math.round(t.basis * 100)} %`);
      else if (t.basis != null) teile.push(`Basisrate ${Math.round(t.basis * 100)} %`);
    }
    teile.push(`Test ${t.beispiele} Beispiele/${t.tokens} Tokens`);
    const zustand = mo.aktiv ? 'AKTIV' : `nicht aktiv${mo.gruende.length ? ` (${mo.gruende.join('; ')})` : ''}`;
    zeilen.push(`- ${name} v${mo.version}: ${zustand} · ${teile.join(' · ')}`);
  }
  return zeilen;
}

/** E235: Stand des Muster-Modells als lesbarer Text (für Hafenmeister/Muster-Meister) */
/** E238: so viele Konsolen-Zeilen bekommt ein Agent (die letzten des Laufs) */
export const HAFEN_KONSOLE_ZEILEN = 80;

/** E238: Trainings-Konsole als Text – Kopf mit Lauf, dann die letzten Zeilen (Entscheidungen markiert) */
export function konsoleText(k: KryptoMusterKonsole, anzahl = HAFEN_KONSOLE_ZEILEN): string {
  if (k.version == null) return 'Noch kein Training gelaufen – keine Konsole.';
  const lauf = k.laeufe.find((l) => l.version === k.version);
  const kopf = `Trainings-Konsole v${k.version}${lauf ? ` (${lauf.erstellt.slice(0, 16).replace('T', ' ')} UTC${lauf.dauerMs != null ? `, ${Math.round(lauf.dauerMs / 1000)} s` : ''})` : ''}${k.laeuft ? ' – läuft noch' : ''}${lauf?.fehler ? ` – FEHLGESCHLAGEN: ${lauf.fehler}` : ''}${lauf && !k.laeuft ? ` · aktiv geworden: ${lauf.aktivGeworden.length ? lauf.aktivGeworden.join(', ') : 'keins'}` : ''}`;
  if (!k.zeilen.length) return `${kopf}
(keine Zeilen – Lauf vor E238)`;
  const zeilen = k.zeilen.slice(-anzahl);
  const zeit = (t: number) => `+${Math.floor(t / 60_000)}:${String(Math.floor((t % 60_000) / 1000)).padStart(2, '0')}`;
  const marke = { info: ' ', gut: '+', warnung: '!', entscheidung: '»' } as const;
  return [
    kopf,
    ...(k.gesamt > zeilen.length ? [`(die letzten ${zeilen.length} von ${k.gesamt} Zeilen)`] : []),
    ...zeilen.map((z) => `${zeit(z.t)} ${marke[z.stufe] ?? ' '} [${z.bereich}] ${z.text}`),
  ].join('\n');
}

export function musterText(m: KryptoMusterStatus) {
  const t = m.training;
  const zeilen = [
    `Muster-Modell · Ziel: erst +${m.ziel.zielProzent} %, bevor −${m.ziel.stopProzent} %, innerhalb ${m.ziel.horizontMin} min`,
    `Training: ${t.laeuft ? `läuft (${Math.round(t.fortschritt)} %)` : 'ruht'} · letztes ${ort(t.letzter)} · nächstes ${ort(t.naechster)}${t.dauerMs != null ? ` · Dauer ${Math.round(t.dauerMs / 1000)} s` : ''}${t.fehler ? ` · Fehler: ${t.fehler}` : ''}`,
    `Daten: ${m.daten.ticks} Ticks von ${m.daten.tokens} Tokens (${ort(m.daten.von)} bis ${ort(m.daten.bis)})`,
  ];
  const mo = m.modell;
  if (!mo) zeilen.push('Modell: noch keins trainiert.');
  else {
    const praez = mo.test.praezision == null ? '– (kein Beispiel mit p ≥ 0,6)' : `${Math.round(mo.test.praezision * 100)} %`;
    zeilen.push(
      `Modell v${mo.version} (${ort(mo.trainiert)}): ${mo.aktiv ? 'AKTIV – gibt Rat' : 'NICHT aktiv – gibt keinen Rat (Test nicht klar besser als Raten)'}`,
      `Test (neueste, nie gesehene Daten): ${mo.test.beispiele} Beispiele · AUC ${z3(mo.test.auc)} (0,5 = Raten) · Präzision bei p ≥ 0,6 ${praez} vs. Basisrate ${Math.round(mo.test.basis * 100)} %`,
      `Gelernt aus ${mo.beispiele} Beispielen, ${Math.round(mo.positivAnteil * 100)} % positiv`,
      `Wichtigste Merkmale: ${mo.merkmale.slice(0, 5).map((x) => `${x.name} ${Math.round(x.wichtigkeit * 100)} %`).join(', ') || '–'}`,
    );
  }
  if (m.modelle?.length) zeilen.push('', ...modelleText(m.modelle), '');
  const rl = m.rl;
  if (!rl) zeilen.push('RL-Agent: noch nicht trainiert.');
  else {
    const z = rl.zeitraffer;
    zeilen.push(`RL-Agent v${rl.version} (${ort(rl.trainiert)}, ${rl.episoden} Episoden) · Zeitraffer auf den Testdaten: ${z.trades} Trades, ${sol(z.gewinnSol)} nach Gebühren, Treffer ${z.trefferquote == null ? '–' : `${Math.round(z.trefferquote * 100)} %`}, ${z.pleiten} Pleiten`);
  }
  if (m.bericht.trim()) zeilen.push('', 'Bericht:', m.bericht.trim().slice(0, 4000));
  return zeilen.join('\n');
}

function finden(u: KryptoUebersicht, ref: string): KryptoBot {
  const r = ref.trim();
  const b = u.bots.find((x) => x.id === r) ?? u.bots.filter((x) => x.einstellung.name.toLowerCase() === r.toLowerCase())[0];
  if (!b) throw new DorfFehler(404, `Keinen Bot „${r.slice(0, 60)}“ gefunden. Bots: ${u.bots.map((x) => `${x.einstellung.name} (${x.id})`).join(', ') || 'keine'}.`);
  const gleich = u.bots.filter((x) => x.einstellung.name.toLowerCase() === r.toLowerCase());
  if (b.id !== r && gleich.length > 1) throw new DorfFehler(409, `Mehrere Bots heißen „${r}“ – nimm die Kennung: ${gleich.map((x) => x.id).join(', ')}.`);
  return b;
}

function nurPaper(b: KryptoBot) {
  if (b.modus !== 'paper') throw new DorfFehler(403, `${b.einstellung.name} ist LIVE (echtes Geld) – Live-Bots ändert, startet und pausiert nur Leif in der App. Bei Gefahr: hafen_notaus.`);
}

function backtestText(j: KryptoBacktest) {
  const kopf = `Backtest ${j.id} · ${j.name} · ${j.status}${j.status === 'laeuft' ? ` (${Math.round(j.fortschritt)} %)` : ''} · Daten ${j.von.slice(0, 16)} – ${j.bis.slice(0, 16)} UTC${j.daten ? ` · ${j.daten.tokens} Tokens, ${j.daten.kurse} Kurse` : ''}`;
  if (j.fehler) return `${kopf}\nFehler: ${j.fehler}`;
  if (!j.ergebnis) return `${kopf}\nNoch nicht fertig – später mit id abfragen.`;
  const r = j.ergebnis;
  // E237: Abdeckung der Aufzeichnung – sagt, wie belastbar der Backtest ist
  const a = r.abdeckung;
  const abdeckung = a
    ? `\nAbdeckung: ${a.tokens} Tokens · mit Kurs ${a.mitKurs} · mit RugCheck ${a.mitRug} · mit Echtzeit-Ticks ${a.mitStrom}${a.kursAbstandSek != null ? ` · Kurse alle ~${Math.round(a.kursAbstandSek)} s` : ''} · Käufe mit Ticks ${a.kaeufeMitStrom}${a.kaeufeVerfallen ? ` · ${a.kaeufeVerfallen} Käufe verfallen (kein Kurs nach der Verzögerung)` : ''}${a.datenende ? ` · Datenende: ${a.datenende} Position(en) zum letzten Kurs geschlossen` : ''}`
    : '';
  const hinweise = r.hinweise?.length ? `\n${r.hinweise.map((h) => `⚠ ${h}`).join('\n')}` : '';
  const lern = r.bandit ? `\n${lernstandText(r.bandit)}` : '';
  // E290: Runden mit Pflicht-Käufen (Last Call) im Backtest
  const runden = r.kennzahlen.runden ? `\n${rundenText(r.kennzahlen.runden)}${r.kennzahlen.runden.letzte.length ? `\n${r.kennzahlen.runden.letzte.slice(0, 12).map((x) => `  ${new Date(x.beginn).toISOString().slice(5, 16).replace('T', ' ')}: ${usd(x.nettoUsd)} · ${x.trades} Trades · Pflicht ${x.erfuellt ? '✓' : '✗'}`).join('\n')}` : ''}${r.pflichtKaeufe != null ? `\nPflicht-Käufe (Last Call): ${r.pflichtKaeufe}` : ''}` : '';
  return `${kopf}\n${kennzahlenText(r.kennzahlen)}\nEntscheidungen: ${r.entscheidungen.buy} buy, ${r.entscheidungen.hold} hold, ${r.entscheidungen.block} block${runden}${abdeckung}${hinweise}${lern}\nHinweis: Vergangenheit ist kein Versprechen – Aufzeichnungen decken nur ab, was das Kryptowerk beobachtet hat.`;
}

export async function hafenAufrufen(name: HafenWerkzeug, eingabe: unknown, u: HafenUmgebung): Promise<WerkzeugAufrufErgebnis> {
  const h = u.hafen;
  if (!h?.eingerichtet) {
    const t = 'Der Hafen ist nicht eingerichtet (Kryptowerk fehlt).';
    u.log(name, eingabe, t, false);
    return { ok: false, text: t };
  }
  const flotte = () => h.anfrage<KryptoUebersicht>('GET', '/uebersicht');
  switch (name) {
    case 'hafen_uebersicht': {
      const f = u.uhr ? mitLlmVerbrauch(await flotte(), u.db, u.uhr) : await flotte();
      const ag = agentenBots(u.db);
      const ohne = f.bots.filter((b) => !b.gruppe);
      const gruppen = [...new Set(f.bots.map((b) => b.gruppe).filter((g): g is NonNullable<typeof g> => !!g))];
      const d = f.dex;
      const text = [
        `Hafen: ${f.bots.length} Bots · Not-Aus ${f.notaus ? 'AKTIV' : 'aus'} · Daten ${f.datenOnline ? 'online' : 'OFFLINE'} · ${f.beobachtet} Tokens beobachtet${f.solUsd ? ` · 1 SOL ≈ ${f.solUsd.toFixed(2)} $` : ''} · Live ${f.liveMoeglich ? 'eingerichtet' : 'nicht eingerichtet'}`,
        ...(d ? [`Markt dex: ${d.beobachtet} Pools beobachtet${d.fehler ? ` · Fehler: ${d.fehler}` : ''} · X-Buzz ${d.xbuzz?.eingerichtet ? `eingerichtet (heute ${d.xbuzz.abfragenHeute} Abfragen, ${d.xbuzz.usdHeute.toFixed(2)} von ${d.xbuzz.deckelUsd.toFixed(2)} $)${d.xbuzz.fehler ? ` · ${d.xbuzz.fehler}` : ''}` : 'NICHT eingerichtet (Bots, die ihn brauchen, bleiben in Cash)'}`] : []),
        ...ohne.map((b) => botZeile(b, ag)),
        ...gruppen.flatMap((g) => gruppeText(g, f.bots.filter((b) => b.gruppe === g), f.gruppen?.[g])),
      ].join('\n');
      u.log(name, eingabe, `${f.bots.length} Bots`, true);
      return { ok: true, text };
    }
    case 'hafen_bot_lesen': {
      const e = z.object({ bot: z.string().min(1).max(100), anzahl: z.number().int().min(1).max(60).default(25) }).parse(eingabe);
      const b = finden(await flotte(), e.bot);
      const t = await h.anfrage<KryptoTerminal>('GET', `/bots/${b.id}/terminal`);
      const zeit = (ms: number) => new Date(ms).toISOString().slice(5, 16).replace('T', ' ');
      const positionen = t.positionen.map((p) => `- ${p.symbol}: Einsatz ${p.einsatzSol.toFixed(3)} SOL, jetzt ${p.wertSol == null ? '?' : p.wertSol.toFixed(3)} SOL (${p.prozent == null ? '?' : pz(p.prozent)}), seit ${zeit(p.geoeffnet)}`);
      const trades = t.trades.slice(0, e.anzahl).map(
        (x) => `- ${zeit(x.zeit)} ${x.art} ${x.symbol} ${x.sol.toFixed(3)} SOL · Gebühr ${x.gebuehrSol.toFixed(4)} · Slippage ${x.slippageProzent.toFixed(1)} %${x.gewinnSol != null ? ` · Ergebnis ${sol(x.gewinnSol)} (${pz(x.gewinnProzent ?? 0)})` : ''} · ${x.grund}`,
      );
      const entscheidungen = t.entscheidungen.slice(0, e.anzahl).map((x) => `- ${zeit(x.zeit)} ${x.aktion} ${x.symbol}${x.sicherheit != null ? ` (${x.sicherheit.toFixed(2)})` : ''} [${x.quelle}] ${x.grund}`);
      u.fremd(); // Token-Namen, Symbole und LLM-Gründe stammen aus fremden Quellen
      const werft = t.werft ? `\nWerft: ${t.werft.bausteine.join(' · ') || 'keine Bausteine'}${t.werft.bandit ? `\n${lernstandText(t.werft.bandit)}` : ''}${t.werft.positionen.length ? `\nProfile offener Positionen: ${t.werft.positionen.map((p) => `${p.symbol}${p.variante ? ` [${p.variante}]` : ''} SL −${p.stopProzent} % · TP +${p.tpProzent.join('/+') || '–'} %${p.sigmaProzent != null ? ` · σ ${p.sigmaProzent} %` : ''}${p.kurveProzent != null ? ` · Kurve ${Math.round(p.kurveProzent)} %` : ''}`).join('; ')}` : ''}` : '';
      const text = `${botZeile(b)}${werft}\nEinstellung:\n${JSON.stringify(b.einstellung, null, 1)}\n\n${fremdinhaltHuelle(
        'hafen',
        `Offene Positionen:\n${positionen.join('\n') || '(keine)'}\n\nLetzte Trades:\n${trades.join('\n') || '(keine)'}\n\nLetzte Entscheidungen:\n${entscheidungen.join('\n') || '(keine)'}`,
      )}`;
      u.log(name, eingabe, `${b.einstellung.name}: ${t.trades.length} Trades`, true, undefined, 'gelesen');
      return { ok: true, text };
    }
    case 'hafen_bot_anlegen': {
      const e = z.object({ einstellung: Teil.default({}), vorlage: z.string().max(40).optional(), starten: z.boolean().default(true) }).parse(eingabe);
      const vorlage = e.vorlage ? KRYPTO_VORLAGEN.find((v) => v.schluessel === e.vorlage) : undefined;
      if (e.vorlage && !vorlage) {
        const t = `Keine Vorlage „${e.vorlage}“. Vorlagen: ${KRYPTO_VORLAGEN.map((v) => v.schluessel).join(', ')}.`;
        u.log(name, eingabe, t, false);
        return { ok: false, text: t };
      }
      const f0 = await flotte();
      const f = { ...f0, bots: f0.bots.filter(zaehlt) };
      const eigene = f.bots.filter((b) => agentenBots(u.db).includes(b.id));
      const eigeneOhneRl = eigene.filter((b) => b.einstellung.art !== 'rl'); // E237: der RL-Bot hat einen eigenen Platz
      if ('modus' in e.einstellung) delete e.einstellung.modus; // es gibt nur Paper
      const einstellung = einstellungZusammenfuehren(vorlage ? vorlage.einstellung(KRYPTO_STANDARD) : KRYPTO_STANDARD, e.einstellung);
      if (einstellung.art === 'rl') einstellung.rl = { ...KRYPTO_RL_STANDARD, ...((e.einstellung.rl as object | undefined) ?? {}) };
      const grenze =
        f.bots.length >= HAFEN_FLOTTE_MAX
          ? `Die Flotte hat schon ${f.bots.length} Bots (höchstens ${HAFEN_FLOTTE_MAX}).`
          : einstellung.art !== 'rl' && eigeneOhneRl.length >= HAFEN_AGENT_MAX_BOTS
            ? `Agenten haben schon ${eigeneOhneRl.length} eigene Bots (höchstens ${HAFEN_AGENT_MAX_BOTS} Regel-/Prompt-Bots; der RL-Bot zählt nicht) – erst einen schwachen eigenen Bot löschen (hafen_bot_loeschen) oder umbauen.`
            : einstellung.art === 'prompt' && eigene.filter((b) => b.einstellung.art === 'prompt').length >= HAFEN_AGENT_MAX_PROMPT
              ? `Schon ${HAFEN_AGENT_MAX_PROMPT} eigene Prompt-Bots (kosten je bis 0,50 $/Tag) – teste die Idee als Regel-Bot oder lösche erst einen Prompt-Bot.`
              : einstellung.art === 'rl' && eigene.filter((b) => b.einstellung.art === 'rl').length >= HAFEN_AGENT_MAX_RL
                ? `Schon ${HAFEN_AGENT_MAX_RL} eigener RL-Bot – stell seine Grenzen mit hafen_bot_aendern nach, statt einen zweiten anzulegen.`
                : null;
      if (grenze) {
        u.log(name, eingabe, grenze, false);
        return { ok: false, text: grenze };
      }
      const b = await h.anfrage<KryptoBot>('POST', '/bots', { einstellung });
      agentenBotsSetzen(u.db, [...agentenBots(u.db).filter((id) => f0.bots.some((x) => x.id === id)), b.id]);
      if (b.modus !== 'paper') throw new DorfFehler(500, 'Unerwartet: neuer Bot ist nicht im Paper Trading.');
      let status = b.status;
      if (!e.starten && b.status === 'laeuft') status = (await h.anfrage<KryptoBot>('POST', `/bots/${b.id}/status`, { status: 'pausiert' })).status;
      await u.merken('hafen_bot_angelegt', `Hafen: Paper-Bot „${b.einstellung.name}“ angelegt`, { id: b.id, name: b.einstellung.name });
      const text = `${b.einstellung.avatar} ${b.einstellung.name} angelegt (Kennung ${b.id}) – Paper Trading, ${status === 'laeuft' ? 'läuft' : status}. Leif kann es zurücknehmen.${f.notaus ? ' Achtung: Not-Aus ist aktiv – der Bot handelt erst, wenn Leif ihn aufhebt.' : ''}`;
      u.log(name, { name: b.einstellung.name, art: b.einstellung.art, ...(e.vorlage ? { vorlage: e.vorlage } : {}) }, text, true, undefined, 'geschrieben');
      return { ok: true, text };
    }
    case 'hafen_bot_aendern': {
      const e = z.object({ bot: z.string().min(1).max(100), einstellung: Teil }).parse(eingabe);
      const f = await flotte();
      const b = finden(f, e.bot);
      nurPaper(b);
      // E237: ein Art-Wechsel eines eigenen Bots darf die Grenzen (10 Regel-/Prompt-Bots, 2 Prompt, 1 RL) nicht umgehen
      const neueArt = e.einstellung.art;
      if (typeof neueArt === 'string' && neueArt !== b.einstellung.art && agentenBots(u.db).includes(b.id)) {
        const andere = f.bots.filter((x) => x.id !== b.id && zaehlt(x) && agentenBots(u.db).includes(x.id));
        const zahl = (art: string) => andere.filter((x) => x.einstellung.art === art).length;
        const grenze =
          neueArt === 'rl' && zahl('rl') >= HAFEN_AGENT_MAX_RL
            ? `Schon ${HAFEN_AGENT_MAX_RL} eigener RL-Bot – keinen zweiten durch Umbau.`
            : neueArt === 'prompt' && zahl('prompt') >= HAFEN_AGENT_MAX_PROMPT
              ? `Schon ${HAFEN_AGENT_MAX_PROMPT} eigene Prompt-Bots – keinen weiteren durch Umbau.`
              : neueArt !== 'rl' && b.einstellung.art === 'rl' && andere.filter((x) => x.einstellung.art !== 'rl').length >= HAFEN_AGENT_MAX_BOTS
                ? `Schon ${HAFEN_AGENT_MAX_BOTS} eigene Regel-/Prompt-Bots – der RL-Bot lässt sich nicht in einen weiteren umbauen.`
                : null;
        if (grenze) {
          u.log(name, eingabe, grenze, false);
          return { ok: false, text: grenze };
        }
      }
      const neu = await h.anfrage<KryptoBot>('PUT', `/bots/${b.id}`, { einstellung: einstellungZusammenfuehren(b.einstellung, e.einstellung) });
      await u.merken('hafen_bot_geaendert', `Hafen: „${b.einstellung.name}“ geändert`, { id: b.id, vorher: b.einstellung }, true);
      const geaendert = Object.keys(e.einstellung).join(', ');
      const text = `${neu.einstellung.name} geändert (${geaendert}). Leif kann es zurücknehmen.`;
      u.log(name, { bot: b.id, felder: geaendert }, text, true, undefined, 'geschrieben');
      return { ok: true, text };
    }
    case 'hafen_bots_anlegen': {
      const e = z.object({ gruppe: z.enum(['turnier']), bots: z.array(z.object({ einstellung: Teil, starten: z.boolean().default(true) })).min(1).max(KRYPTO_TURNIER_MAX) }).parse(eingabe);
      const f = await flotte();
      const schon = f.bots.filter((b) => b.gruppe === e.gruppe).length;
      if (schon + e.bots.length > KRYPTO_TURNIER_MAX) {
        const t = `Die Gruppe ${e.gruppe} hat schon ${schon} Bots – höchstens ${KRYPTO_TURNIER_MAX}. Erst schwache löschen (hafen_bot_loeschen) oder weniger anlegen.`;
        u.log(name, { gruppe: e.gruppe, anzahl: e.bots.length }, t, false);
        return { ok: false, text: t };
      }
      const liste = e.bots.map((x) => {
        const teil = { ...x.einstellung };
        delete teil.modus;
        return { einstellung: einstellungZusammenfuehren(KRYPTO_STANDARD, { markt: 'dex', ...teil }), starten: x.starten };
      });
      const r = await h.anfrage<{ ergebnisse: ({ ok: true; bot: KryptoBot } | { ok: false; fehler: string })[] }>('POST', '/bots/stapel', { gruppe: e.gruppe, bots: liste });
      const neu = r.ergebnisse.flatMap((x) => (x.ok ? [x.bot] : []));
      if (neu.some((b) => b.modus !== 'paper')) throw new DorfFehler(500, 'Unerwartet: neuer Bot ist nicht im Paper Trading.');
      if (neu.length) {
        agentenBotsSetzen(u.db, [...agentenBots(u.db).filter((id) => f.bots.some((x) => x.id === id)), ...neu.map((b) => b.id)]);
        await u.merken('hafen_bots_angelegt', `Hafen: ${neu.length} Paper-Bots in der Gruppe ${e.gruppe} angelegt`, { ids: neu.map((b) => b.id), gruppe: e.gruppe });
      }
      const zeilen = r.ergebnisse.map((x, i) => {
        const nameI = String((liste[i]!.einstellung as { name?: unknown }).name ?? `#${i + 1}`);
        return x.ok ? `✓ ${x.bot.einstellung.avatar} ${x.bot.einstellung.name} (${x.bot.id}) – ${x.bot.status === 'laeuft' ? 'läuft' : x.bot.status}` : `✗ ${nameI}: ${x.fehler}`;
      });
      const text = `${neu.length} von ${liste.length} Bots in der Gruppe ${e.gruppe} angelegt (Paper Trading, Markt dex). Leif kann alle mit einem Klick zurücknehmen.${f.notaus ? ' Achtung: Not-Aus ist aktiv.' : ''}\n${zeilen.join('\n')}`;
      u.log(name, { gruppe: e.gruppe, anzahl: liste.length, angelegt: neu.length }, `${neu.length}/${liste.length} angelegt`, neu.length > 0, undefined, 'geschrieben');
      return { ok: neu.length > 0, text };
    }
    case 'hafen_gruppe_status': {
      const e = z.object({ gruppe: z.enum(['turnier']), status: z.enum(['laeuft', 'pausiert']) }).parse(eingabe);
      const r = await h.anfrage<{ bots: number }>('POST', `/gruppen/${e.gruppe}/status`, { status: e.status });
      const text = `Gruppe ${e.gruppe}: ${r.bots} Bots ${e.status === 'laeuft' ? 'laufen' : 'pausiert'}.`;
      u.log(name, eingabe, text, true);
      return { ok: true, text };
    }
    case 'hafen_gruppe_einstellen': {
      const e = z.object({ gruppe: z.enum(['turnier']), einstellung: z.record(z.string(), z.unknown()).optional() }).strict().parse(eingabe);
      if (!e.einstellung) {
        const g = await h.anfrage<KryptoGruppenEinstellung>('GET', `/gruppen/${e.gruppe}/einstellung`);
        u.log(name, eingabe, 'gelesen', true);
        return { ok: true, text: `Gruppe ${e.gruppe}: ${JSON.stringify(g)}` };
      }
      const r = await h.anfrage<{ vorher: KryptoGruppenEinstellung; nachher: KryptoGruppenEinstellung }>('PUT', `/gruppen/${e.gruppe}/einstellung`, { einstellung: e.einstellung });
      await u.merken('hafen_gruppe_eingestellt', `Hafen: Gruppe ${e.gruppe} eingestellt (${Object.keys(e.einstellung).join(', ')})`, { gruppe: e.gruppe, vorher: r.vorher });
      const text = `Gruppe ${e.gruppe} eingestellt – jetzt: ${JSON.stringify(r.nachher)}. Leif kann es zurücknehmen.`;
      u.log(name, eingabe, text, true, undefined, 'geschrieben');
      return { ok: true, text };
    }
    case 'hafen_bot_status': {
      const e = z.object({ bot: z.string().min(1).max(100), status: z.enum(['laeuft', 'pausiert']) }).parse(eingabe);
      const b = finden(await flotte(), e.bot);
      nurPaper(b);
      const neu = await h.anfrage<KryptoBot>('POST', `/bots/${b.id}/status`, { status: e.status });
      const text = `${neu.einstellung.name}: ${neu.status === 'laeuft' ? 'läuft' : 'pausiert'}.`;
      u.log(name, eingabe, text, true);
      return { ok: true, text };
    }
    case 'hafen_backtest': {
      const e = z
        .object({ id: z.string().uuid().optional(), bot: z.string().min(1).max(100).optional(), einstellung: Teil.optional(), stunden: z.number().min(0.2).max(720).optional() })
        .parse(eingabe ?? {});
      if (e.id) {
        const j = await h.anfrage<KryptoBacktest>('GET', `/backtests/${e.id}`);
        u.log(name, eingabe, `${j.status}`, true);
        return { ok: true, text: backtestText(j) };
      }
      if (!e.bot && !e.einstellung) {
        const l = await h.anfrage<{ bereich: { von: string | null; bis: string | null }; bereichDex?: { von: string | null; bis: string | null }; jobs: KryptoBacktest[] }>('GET', '/backtests');
        const dexB = l.bereichDex?.von ? ` · Markt dex: ${l.bereichDex.von.slice(0, 16)} bis ${l.bereichDex.bis?.slice(0, 16) ?? '–'} UTC` : ' · Markt dex: noch keine';
        const text = `Aufzeichnungen Pump.fun: ${l.bereich.von?.slice(0, 16) ?? '–'} bis ${l.bereich.bis?.slice(0, 16) ?? '–'} UTC${dexB}\n${l.jobs.slice(0, 10).map((j) => `- ${j.id} · ${j.name} · ${j.status}${j.ergebnis ? ` · ${sol(j.ergebnis.kennzahlen.gewinnSol)}` : ''}`).join('\n') || '(noch keine Backtests)'}`;
        u.log(name, eingabe, `${l.jobs.length} Backtests`, true);
        return { ok: true, text };
      }
      const basis = e.bot ? finden(await flotte(), e.bot).einstellung : KRYPTO_STANDARD;
      const einstellung = einstellungZusammenfuehren(basis, e.einstellung ?? {});
      if (einstellung.art === 'prompt' || einstellung.art === 'rl') {
        const t =
          einstellung.art === 'rl'
            ? 'Backtests gibt es nur für Regel- und Lern-Bots – den RL-Bot prüft das Training selbst im Zeitraffer (hafen_muster). Setze einstellung.art = "regeln" für einen Backtest.'
            : 'Backtests gibt es nur für Regel-Bots (ein LLM über Tausende alte Tokens wäre teuer und nicht wiederholbar). Setze einstellung.art = "regeln" und passende Filter/Punkte.';
        u.log(name, eingabe, t, false);
        return { ok: false, text: t };
      }
      const j = await h.anfrage<KryptoBacktest>('POST', '/backtests', { einstellung, ...(e.stunden ? { vonStunden: e.stunden } : {}) });
      u.log(name, { bot: e.bot, stunden: e.stunden }, `gestartet ${j.id}`, true);
      return { ok: true, text: `${backtestText(j)}\nMit hafen_backtest {"id": "${j.id}"} abfragen.` };
    }
    case 'hafen_bot_loeschen': {
      const e = z.object({ bot: z.string().min(1).max(100), grund: z.string().trim().min(3).max(200), turnier: z.boolean().default(false) }).parse(eingabe);
      const b = finden(await flotte(), e.bot);
      nurPaper(b);
      if (b.gruppe === 'turnier' && !e.turnier) {
        const t = `${b.einstellung.name} gehört zur Gruppe turnier – nicht zu deiner Flotte. Nur auf Leifs Wunsch mit turnier: true löschen.`;
        u.log(name, eingabe, t, false);
        return { ok: false, text: t };
      }
      if (!agentenBots(u.db).includes(b.id)) {
        const t = `${b.einstellung.name} ist Leifs Bot – löschen darf ihn nur Leif. Du kannst ihn höchstens empfehlen.`;
        u.log(name, eingabe, t, false);
        return { ok: false, text: t };
      }
      await h.anfrage('DELETE', `/bots/${b.id}`);
      agentenBotsSetzen(u.db, agentenBots(u.db).filter((id) => id !== b.id));
      const k = b.kennzahlen;
      const text = `${b.einstellung.name} gelöscht (${k.trades} Trades, Gewinn nach Gebühren ${sol(k.gewinnSol)}): ${e.grund}`;
      u.log(name, eingabe, text, true, undefined, 'geschrieben');
      return { ok: true, text };
    }
    case 'hafen_muster': {
      const e = z.object({ training: z.boolean().optional(), konsole: z.boolean().optional() }).parse(eingabe ?? {});
      if (e.konsole && !e.training) {
        const k = await h.anfrage<KryptoMusterKonsole>('GET', '/muster/konsole');
        u.log(name, eingabe, k.version == null ? 'keine Konsole' : `Konsole v${k.version} (${k.gesamt} Zeilen)`, true, undefined, 'gelesen');
        return { ok: true, text: konsoleText(k) };
      }
      if (e.training) {
        try {
          await h.anfrage('POST', '/muster/training', {});
        } catch (x) {
          if (x instanceof DorfFehler && x.status === 409) {
            const t = 'Das Training läuft schon – in ein paar Minuten mit hafen_muster (ohne Eingabe) nachsehen.';
            u.log(name, eingabe, t, true);
            return { ok: true, text: t };
          }
          throw x;
        }
        const t = 'Training gestartet (dauert einige Minuten) – danach mit hafen_muster (ohne Eingabe) den Bericht lesen.';
        u.log(name, eingabe, t, true);
        return { ok: true, text: t };
      }
      const m = await h.anfrage<KryptoMusterStatus>('GET', '/muster');
      u.log(name, eingabe, m.modell ? `v${m.modell.version} ${m.modell.aktiv ? 'aktiv' : 'inaktiv'}` : 'kein Modell', true, undefined, 'gelesen');
      return { ok: true, text: musterText(m) };
    }
    case 'hafen_vorlagen': {
      const text = [
        'Vorlagen der Werft (hafen_bot_anlegen {vorlage: "<schlüssel>", einstellung: {…Abweichungen}}):',
        ...KRYPTO_VORLAGEN.map((v) => {
          const x = v.einstellung(KRYPTO_STANDARD);
          const bau = [
            x.filter.kurveMinProzent || (x.filter.kurveMaxProzent ?? 100) < 100 ? `Kurve ${x.filter.kurveMinProzent ?? 0}–${x.filter.kurveMaxProzent ?? 100} %` : null,
            x.regeln.schwarm?.an ? `Schwarm ≥ ${x.regeln.schwarm.minBots} in ${x.regeln.schwarm.minuten} min${x.regeln.schwarm.pflicht ? ' (Pflicht)' : ''}` : null,
            x.ausstieg.volatil?.an ? `Stopp ${x.ausstieg.volatil.slFaktor}σ / TP ${x.ausstieg.volatil.tpFaktor}σ` : null,
            x.ausstieg.zeitStopp?.minuten ? `Zeit-Stopp ${x.ausstieg.zeitStopp.minuten} min < ${x.ausstieg.zeitStopp.minPlusProzent} %` : null,
            x.art === 'bandit' ? `${x.bandit?.arme.length ?? 0} Varianten (Lern-Bot)` : `ab ${x.regeln.minPunkte} Punkten`,
          ].filter(Boolean);
          return `- ${v.avatar} ${v.name} [${v.schluessel}] – ${v.kurz}\n  Idee: ${v.idee}\n  Bausteine: ${bau.join(' · ')} · TP +${x.ausstieg.takeProfit.map((t) => t.beiProzent).join('/+')} % · SL −${x.ausstieg.stopLossProzent} % · ≤ ${x.ausstieg.maxHaltMinuten} min`;
        }),
        '',
        'Standard-Varianten des Lern-Bots (bandit.arme):',
        ...KRYPTO_BANDIT_STANDARD.arme.map((a) => `- ${a.name}: ab ${a.minPunkte} Punkten · TP +${a.takeProfit.map((t) => t.beiProzent).join('/+')} % · SL −${a.stopLossProzent} % · Trail ${a.trailingProzent} % · ≤ ${a.maxHaltMinuten} min`),
        '',
        'Ehrlich: Keine Vorlage ist ein Versprechen – die meisten neuen Pump.fun-Tokens verlieren. Vergleichen über mehrere Tage im Paper und mit Backtests.',
      ].join('\n');
      u.log(name, eingabe, `${KRYPTO_VORLAGEN.length} Vorlagen`, true, undefined, 'gelesen');
      return { ok: true, text };
    }
    case 'hafen_lernbot': {
      const e = z.object({ bot: z.string().min(1).max(100), aktion: z.enum(['lesen', 'vortrainieren', 'zuruecksetzen']), stunden: z.number().min(0.2).max(720).optional() }).parse(eingabe);
      const b = finden(await flotte(), e.bot);
      if (b.einstellung.art !== 'bandit') {
        const t = `${b.einstellung.name} ist kein Lern-Bot (art ${b.einstellung.art}). Lern-Bots: art "bandit" (Vorlage „lerner“).`;
        u.log(name, eingabe, t, false);
        return { ok: false, text: t };
      }
      if (e.aktion === 'lesen') {
        const t = await h.anfrage<KryptoTerminal>('GET', `/bots/${b.id}/terminal`);
        const text = t.werft?.bandit ? `${b.einstellung.avatar} ${b.einstellung.name}\n${lernstandText(t.werft.bandit)}` : `${b.einstellung.name}: noch kein Lernstand.`;
        u.log(name, eingabe, `${t.werft?.bandit?.trades ?? 0} Trades`, true, undefined, 'gelesen');
        return { ok: true, text };
      }
      nurPaper(b);
      if (e.aktion === 'zuruecksetzen') {
        const r = await h.anfrage<{ geloescht: number }>('POST', `/bots/${b.id}/lernstand/zuruecksetzen`, {});
        const text = `${b.einstellung.name}: Lernstand gelöscht (${r.geloescht} Varianten) – lernt von vorn.`;
        u.log(name, eingabe, text, true, undefined, 'geschrieben');
        return { ok: true, text };
      }
      const j = await h.anfrage<KryptoBacktest>('POST', '/backtests', { einstellung: b.einstellung, lernenFuer: b.id, ...(e.stunden ? { vonStunden: e.stunden } : {}) });
      u.log(name, { bot: b.id, aktion: 'vortrainieren', stunden: e.stunden }, `Backtest ${j.id}`, true, undefined, 'geschrieben');
      return { ok: true, text: `Vortraining gestartet (Backtest ${j.id}) – danach steht der Lernstand im Bot. Mit hafen_backtest {"id": "${j.id}"} das Ergebnis abfragen.` };
    }
    case 'hafen_notaus': {
      const e = z.object({ grund: z.string().trim().min(3).max(200) }).parse(eingabe);
      const f = await h.anfrage<KryptoUebersicht>('POST', '/notaus', { grund: `Not-Aus (Agent): ${e.grund}`.slice(0, 100) });
      await u.merken('hafen_notaus', `Hafen: NOT-AUS gezogen – ${e.grund}`, { grund: e.grund });
      const text = `🛑 Not-Aus gezogen: alle ${f.bots.length} Bots gestoppt. Leif ist benachrichtigt und kann ihn aufheben.`;
      u.log(name, eingabe, text, true, undefined, 'geschrieben');
      return { ok: true, text };
    }
  }
}
