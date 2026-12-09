// E227: Hafen – Krypto-Trading-Bots (Paper Trading). Typen für Kryptowerk, Dorf und App.
// Beträge in SOL, wenn nicht anders angegeben. Es gibt keinen Hebel.

export type KryptoModus = 'paper' | 'live';
export type KryptoBotStatus = 'laeuft' | 'pausiert' | 'gestoppt';

export interface KryptoTakeProfit {
  /** Kursgewinn seit Einstieg in % */
  beiProzent: number;
  /** so viel % der ursprünglichen Menge verkaufen */
  verkaufProzent: number;
}

export interface KryptoEinstellung {
  name: string;
  /** ein Emoji als Avatar */
  avatar: string;
  /** E235: rl = handelt nach Muster-Modell + RL-Agent (nur Paper); E252: bandit = Lern-Bot (Regeln + Thompson Sampling über Varianten) */
  art: 'regeln' | 'prompt' | 'rl' | 'bandit' | 'turnier';
  /**
   * E276: Markt – pumpfun (Standard: neue Tokens auf der Bonding Curve) oder dex (Solana-Pools PumpSwap/Raydium/Meteora/Orca über
   * DexScreener + GeckoTerminal, Kurse jede Minute, wie im Turnier „Grok Arena“). Für dex gelten die Filter/Regeln/Ausstiege mit
   * „(dex)“; Pump.fun-Filter (Rug, Dev, Kurve …) wirken dort nicht.
   */
  markt?: 'pumpfun' | 'dex';
  /** E252: nur bei art = bandit – die Varianten, unter denen er online lernt */
  bandit?: KryptoBandit;
  /** E235: nur bei art = rl – Grenzen, die der Hafenmeister alle 5 h nachstellt */
  rl?: KryptoRlGrenzen;
  /** nur bei art = prompt: die Strategie in eigenen Worten */
  prompt: string;
  startkapitalSol: number;
  filter: {
    /** RugCheck score_normalised (0–100, höher = riskanter) – höchstens */
    maxRugScore: number;
    /** keine Risiken der Stufe „danger“ */
    keineGefahr: boolean;
    minVolumenUsdM5: number;
    minKaeufeM5: number;
    /** Käufe ÷ Verkäufe der letzten 5 min mindestens */
    minKaufVerhaeltnis: number;
    minAlterSek: number;
    maxAlterSek: number;
    minMarketCapUsd: number;
    maxMarketCapUsd: number;
    /** Anteil des Entwicklers am Angebot beim Start (initialBuy) höchstens, in % */
    maxDevProzent: number;
    /** größter einzelner Halter höchstens, in % (RugCheck) */
    maxTopHalterProzent: number;
    /** SOL in der Bonding Curve bzw. im Pool mindestens */
    minLiquiditaetSol: number;
    /** E234: höchstens so viele ANDERE Tokens darf derselbe Ersteller in den 24 h davor gestartet haben (Serien-Rugger) */
    maxDevTokens24h?: number;
    /** E234: Käufe ÷ Verkäufe der letzten 60 s aus dem Echtzeit-Strom mindestens (0 = aus; ohne Strom-Daten keine Sperre) */
    minEchtzeitKaufVerhaeltnis?: number;
    /** E252: Füllstand der Bonding Curve in % (0 = frisch, 100 = Abschluss → PumpSwap) – nur Tokens dazwischen (0/100 = aus) */
    kurveMinProzent?: number;
    kurveMaxProzent?: number;
    /** E276 (dex): Pool-Liquidität in US-Dollar mindestens / höchstens (unter max, „Gebühren-Bremse“) */
    minLiquiditaetUsd?: number;
    maxLiquiditaetUsd?: number;
    /** E276 (dex): Trades (Käufe + Verkäufe) der letzten Stunde mindestens */
    minTxH1?: number;
    /** E276 (dex): so lange muss das Dorf den Token schon beobachten (Kurse jede Minute), bevor er gekauft wird */
    minHistorieMinuten?: number;
    /** E276 (dex): Abstand zum beobachteten 60-min-Hoch – kaufen nur im Rücksetzer (z. B. 3–30 % unter dem Hoch) */
    ruecksetzer60m?: { minProzent: number; maxProzent: number };
    /** E276 (dex): „nicht hinterherlaufen“ – Kursänderung 1 h / 5 min höchstens (in %) */
    maxAenderungH1?: number;
    maxAenderungM5?: number;
    /** E276 (dex): Kursänderung 1 h mindestens als Betrag (kein flaches Momentum) */
    minAbsAenderungH1?: number;
    /** E276 (dex): Rug-Filter für junge Pools – unter `unterStunden` alt muss Liquidität ÷ Marktwert unter `grenze` liegen (Marktwert unbekannt = kein Kauf) */
    maxLiqZuMcap?: { grenze: number; unterStunden: number };
    /**
     * E290 (dex, Turnier „young_coin“): Pools jünger als `unterMinuten` – Ausstieg immer im Stil `stil` (Turnier: full) und höchstens
     * `maxUsd` je Kauf
     */
    jungeCoins?: { unterMinuten: number; stil: 'full' | 'split' | 'runner'; maxUsd: number };
  };
  regeln: {
    /** Punkte (0–100) ab denen gekauft wird */
    minPunkte: number;
    /** E235: so viele Punkte (0–30) darf der Rat des Muster-Modells beisteuern – 0 = nur anzeigen (Standard, bis es sich bewährt hat) */
    musterGewicht?: number;
    /** E237: Alarm-Schwellen der Kursvorhersage (gilt für RL-Bots und Bots mit musterGewicht > 0):
     *  🚀 vorhergesagt ≥ anstiegProzent in ≤ 2 min → Kauf auch unter minPunkte (Sperren und Risk-Gate gelten weiter);
     *  💥 vorhergesagt ≤ −fallProzent in ≤ 2 min → gehaltene Position sofort verkaufen */
    alarm?: { anstiegProzent: number; fallProzent: number };
    /**
     * E242: Muster-Schicht – kauft und verkauft wie gewohnt (Punkte/LLM unverändert), dazu:
     *  Kauf auch, wenn 🚀 Alarm UND die Vorhersage auf 2–5 min steigt; KEIN Kauf, wenn Fall vorhergesagt
     *  (💥, Absturz ≥ 35 % oder 1/2/5 min ≤ −fallProzent); Verkauf früher bei 💥/Absturz ≥ 70 % oder wenn es kurz (30 s/1 min)
     *  ≤ −fallProzent fallen soll und lang (2/5 min) nicht steigt.
     */
    musterSchicht?: { an: boolean; fallProzent: number };
    /**
     * E244: zusätzliche Signale (je Häkchen an/aus) – geben Punkte und gehen an das LLM:
     *  boost: DexScreener-Boost aktiv / Top-Boost / Profil bezahlt; socials: X, Telegram, Website (Pump.fun-Metadaten, DexScreener);
     *  smart: Smart-Money-Wallets unter den ersten Käufern (über Leifs Helius-RPC)
     */
    signale?: { boost: boolean; socials: boolean; smart: boolean; xBuzz?: KryptoXBuzz };
    /** E252: Schwarm – wie viele ANDERE Bots der Flotte den Token in den letzten `minuten` gekauft haben: je Bot +10 Punkte (≤ 30);
     *  mit `pflicht` kein Kauf unter `minBots` */
    schwarm?: { an: boolean; minBots: number; minuten: number; pflicht: boolean };
    /**
     * E276 (dex): Reihenfolge der Kandidaten, die alle Filter bestehen (wie das Turnier-Starter-Kit):
     *  trending = Top-Boost/GeckoTerminal-Trending zuerst, dann Rücksetzer −5…−20 % in 1 h, dann Volumen 1 h;
     *  buzz = X-Posts zuerst; volumenSpike = Volumen 5 min × 12 ÷ Volumen 1 h; juengste = jüngster Pool zuerst;
     *  buzzDip = ≥ 5 X-Posts UND 8–30 % unter dem 60-min-Hoch zuerst
     */
    sortierung?: 'trending' | 'buzz' | 'volumenSpike' | 'juengste' | 'buzzDip';
    /** E276 (dex): nur die besten N Kandidaten kommen in Frage (bzw. in den Brief des Turnier-Bots) */
    topN?: number;
    /** E276 (dex): Einstiege nur alle N Minuten prüfen (Ausstiege laufen jede Minute) */
    taktMinuten?: number;
    /** E290 (dex): Pflicht je Runde wie im Turnier – siehe KryptoPflicht */
    pflicht?: KryptoPflicht;
  };
  /** nur bei art = prompt: Kauf erst ab dieser Sicherheit des LLM (0–1) */
  minSicherheit: number;
  limits: {
    /** höchstens so viel SOL je Trade */
    einsatzProTradeSol: number;
    /** Positionsgröße in % des freien Kapitals (der kleinere Wert gilt) */
    positionProzent: number;
    /** ist der Tagesverlust (Wien) erreicht, kauft der Bot bis morgen nichts mehr */
    maxTagesverlustSol: number;
    maxOffen: number;
    /** höchstens so viele LLM-Bewertungen am Tag (nur Prompt-Bots) */
    maxLlmProTag: number;
    /** E276: in US-Dollar – Startkapital (beim Anlegen zum aktuellen SOL-Kurs in SOL umgerechnet, ersetzt startkapitalSol) */
    budgetUsd?: number;
    /** E276: Einsatz je Trade in US-Dollar (zum Kurs beim Kauf; ersetzt einsatzProTradeSol) */
    einsatzProTradeUsd?: number;
    /** E276: Tagesverlust in US-Dollar (ersetzt maxTagesverlustSol) */
    maxTagesverlustUsd?: number;
    /** E290: LLM-Budget je Tag in US-Dollar für Turnier-Bots (Standard 0,10, höchstens 1) – danach entscheidet die Regel */
    llmBudgetUsdTag?: number;
  };
  ausstieg: {
    takeProfit: KryptoTakeProfit[];
    /** Verlust seit Einstieg in % */
    stopLossProzent: number;
    /** Rückgang vom Höchstkurs seit Einstieg in % (0 = aus) */
    trailingProzent: number;
    /** 0 = aus (E276) */
    maxHaltMinuten: number;
    /**
     * E276 (dex): Ausstiegs-Stil wie im Turnier – Take-Profit ist die erste Stufe von takeProfit (beiProzent):
     *  full = alles verkaufen; split = tpVerkaufProzent verkaufen, Rest läuft mit Stopp auf Einstand + Trailing (runnerTrailProzent);
     *  runner = nur tpVerkaufProzent (Standard 25 %) verkaufen, Rest läuft genauso
     */
    stil?: 'full' | 'split' | 'runner';
    tpVerkaufProzent?: number;
    runnerTrailProzent?: number;
    /** E276 (dex): fällt die Pool-Liquidität unter so viele US-Dollar, sofort alles verkaufen (0 = aus) */
    liquiditaetNotausUsd?: number;
    /** E234: fällt die echte SOL-Liquidität der Kurve in EINEM Trade um so viel %, sofort verkaufen (0 = aus) */
    notausEinzelverkaufProzent?: number;
    /** E252: Stop/Trailing/Take-Profit nach der Schwankung der letzten 2 min (σ aus dem Echtzeit-Strom, beim Kauf festgehalten):
     *  Stop = Trailing = slFaktor × σ (3–60 %), Take-Profit-Stufen skaliert, sodass die erste bei tpFaktor × σ liegt */
    volatil?: { an: boolean; slFaktor: number; tpFaktor: number };
    /** E252: Zeit-Stopp – nach `minuten` raus, wenn das Plus unter `minPlusProzent` liegt (0 min = aus) */
    zeitStopp?: { minuten: number; minPlusProzent: number };
    /** E290 (dex): Take-Profit und freiwillige Verkäufe (Haltedauer) erst, wenn die Pflicht der Runde erfüllt ist – Stop-Loss,
     *  Trailing, Liquiditäts-Notaus und Glocke immer */
    mindestHaltenBisPflicht?: boolean;
    /** E290 (dex): Trailing erst scharf, wenn das Hoch so viel % über dem Einstieg lag (Turnier: 10; 0 = sofort) */
    trailAbProzent?: number;
    /** E290 (dex): offene Positionen zum Ende der Runde (regeln.pflicht.rundeMinuten, sonst 60) verkaufen statt nach maxHaltMinuten */
    glockeZurRunde?: boolean;
  };
  simulation: {
    /** Zeit zwischen Entscheidung und Ausführung */
    verzoegerungMs: number;
    /** Priority Fee je Transaktion */
    prioritaetSol: number;
    /** so viel % der Transaktionen schlagen fehl (Gebühr ist trotzdem weg) */
    fehlschlagProzent: number;
    /** Gebühr des Ausführungswegs (PumpPortal Local: 0,5 %) – auch im Paper Trading, damit Paper = Live */
    portalGebuehrProzent?: number;
    /**
     * E276 (dex): realistisch = Pool-Gebühr + Preiseinfluss nach Liquidität + Netzgebühr, Verzögerung, Fehlschläge;
     * flat = genau gebuehrProSeiteProzent je Kauf und Verkauf, sonst nichts (Turnier-Regeln: 0,5 %, keine Slippage)
     */
    gebuehrModell?: 'realistisch' | 'flat';
    gebuehrProSeiteProzent?: number;
  };
  /** nur Live: erlaubte Abweichung beim Ausführen in % (an PumpPortal) */
  slippageProzent?: number;
}

/** E277: X-Buzz – Posts auf X über den Token in den letzten `minuten` (X-API Counts); Kauf nur ab `minPosts` */
export interface KryptoXBuzz {
  an: boolean;
  minPosts: number;
  minuten: number;
}

/**
 * E290: Pflicht je Runde wie im Turnier „Grok Arena 3“ (participation_floor + LAST CALL). Die Uhr teilt die Zeit in Runden zu
 * `rundeMinuten` (volle Vielfache ab 00:00 UTC). Qualifizierend ist ein Kauf in der Runde mit ≥ minUsd Einsatz, der ≥ minDollarMinuten
 * (Einsatz × Minuten offen) gehalten wurde. Ist das bis Rundenende nicht mehr zu schaffen, bekommt der Bot zwischen Minute
 * lastCallAbMin und lastCallBisMin einen Last Call: Kauf des besten Kandidaten seiner Sortierung, der die harten Sperren besteht.
 */
export interface KryptoPflicht {
  an: boolean;
  rundeMinuten: number;
  minUsd: number;
  minDollarMinuten: number;
  lastCallAbMin: number;
  lastCallBisMin: number;
}
export const KRYPTO_PFLICHT_STANDARD: KryptoPflicht = { an: true, rundeMinuten: 60, minUsd: 100, minDollarMinuten: 1000, lastCallAbMin: 25, lastCallBisMin: 45 };

/** E290: Einstellungen einer Gruppe (Turnier: crowd_cap der Grok Arena 3 + LLM-Gesamtdeckel) */
export interface KryptoGruppenEinstellung {
  /** Rundenlänge für den Crowd-Cap */
  rundeMinuten: number;
  crowd: {
    an: boolean;
    /** höchstens so viele Bots der Gruppe kaufen denselben Coin in einer Runde */
    maxBotsJeCoin: number;
    /** höchstens so viel US-Dollar offene Kosten je Coin über alle Bots der Gruppe */
    maxUsdJeCoin: number;
    /** ein Bot, der seine Pflicht der Runde noch nicht erfüllt hat, darf als Bot Nr. maxBotsJeCoin+1 … maxBots mit höchstens maxUsd rein */
    ueberlauf: { maxBots: number; maxUsd: number };
  };
  /** LLM-Deckel für alle Bots der Gruppe zusammen (US-Dollar je Tag, Wiener Tag) */
  llmTagUsd: number;
}
export const KRYPTO_GRUPPE_STANDARD: KryptoGruppenEinstellung = {
  rundeMinuten: 60,
  crowd: { an: true, maxBotsJeCoin: 3, maxUsdJeCoin: 800, ueberlauf: { maxBots: 5, maxUsd: 150 } },
  llmTagUsd: 5,
};
/** E290: Grenzen der LLM-Budgets (das Dorf schneidet hart ab) */
export const KRYPTO_TURNIER_LLM_BOT_MAX_USD = 1;
export const KRYPTO_TURNIER_LLM_GRUPPE_MAX_USD = 50;

/** E290: Runden-Bilanz eines Bots mit Pflicht bzw. in einer Gruppe (abgeschlossene Runden, neueste zuerst) */
export interface KryptoRunden {
  rundeMinuten: number;
  /** abgeschlossene Runden seit Beginn des Abschnitts (höchstens die letzten 168) */
  anzahl: number;
  imPlus: number;
  pflichtErfuellt: number;
  /** Summe bzw. Mittel des Netto-Ergebnisses je Runde (geschlossene Positionen, zum heutigen SOL-Kurs in US-Dollar) */
  nettoUsd: number;
  nettoUsdJeRunde: number | null;
  /** laufende Runde */
  aktuell: { beginn: number; minute: number; erfuellt: boolean; aufKurs: boolean; dollarMinuten: number; lastCalls: number };
  letzte: { beginn: number; nettoUsd: number; erfuellt: boolean; trades: number }[];
}

/** E278: Gruppen von Bots (Turnier: nur Paper, eigene Grenze, zählen nicht in die Flotte) */
export const KRYPTO_GRUPPEN = ['turnier'] as const;
export type KryptoGruppe = (typeof KRYPTO_GRUPPEN)[number];
/** E278: höchstens so viele Bots in der Gruppe „turnier“ */
export const KRYPTO_TURNIER_MAX = 50;

/** E252: eine Variante des Lern-Bots – Einstiegsschwelle + Ausstiegsprofil */
export interface KryptoBanditArm {
  name: string;
  minPunkte: number;
  takeProfit: KryptoTakeProfit[];
  stopLossProzent: number;
  trailingProzent: number;
  maxHaltMinuten: number;
}
export interface KryptoBandit {
  arme: KryptoBanditArm[];
  /** Vorwissen: so viele „gedachte“ Trades mit Rendite 0 je Variante (bremst frühe Ausreißer, 1–20) */
  vorwissen: number;
}

export interface KryptoKennzahlen {
  kapitalSol: number;
  startSol: number;
  /** Kapital ÷ Startkapital */
  faktor: number;
  gewinnSol: number;
  gewinnProzent: number;
  trades: number;
  gewonnen: number;
  verloren: number;
  trefferquote: number | null;
  /** größter Rückgang der Equity in % (0–100) */
  maxDrawdownProzent: number;
  offen: number;
  gebuehrenSol: number;
  /** Gebühren nach Art */
  gebuehrenArt: { pumpSol: number; portalSol: number; netzSol: number };
  /** gehandeltes Volumen (Käufe + Verkäufe) */
  umsatzSol: number;
  geblockteRugs: number;
  heuteSol: number;
  /** E234: Ergebnis je Tag (Wien, letzte 7 Tage mit geschlossenen Positionen, neuester zuerst) */
  tage?: { tag: string; gewinnSol: number; trades: number }[];
  /** E290: Runden (nur Bots mit regeln.pflicht oder in einer Gruppe) */
  runden?: KryptoRunden;
  /** E235: frisches Spielgeld für RL-Bots nach Pleite – zählt zum Startkapital, nie als Gewinn */
  nachschussSol?: number;
  nachschuesse?: number;
}

// ---- E235: Muster-Modell (überwacht) + RL-Agent ------------------------------------------------------

export interface KryptoRlGrenzen {
  /** Kauf nur, wenn das Muster-Modell mindestens diese Wahrscheinlichkeit für „erst +Ziel, dann −Stop“ sieht (0–1) */
  minSicherheit: number;
  /** so oft probiert der Agent im Paper eine zufällige Handlung (0–0,3) – zum Lernen */
  erkunden: number;
  /** Nachschuss nach Pleite (Paper-Spielgeld, zählt nie als Gewinn) */
  nachschuss: boolean;
  /** E236: kein Kauf, wenn der Absturz-Erkenner mindestens so viel sieht (0–1); gehalten ab 0,7 sofort raus (harte Sicherung) */
  maxAbsturz?: number;
}

export const KRYPTO_RL_STANDARD: KryptoRlGrenzen = { minSicherheit: 0.6, erkunden: 0.05, nachschuss: true, maxAbsturz: 0.35 };

/** E246: Signale, aus denen das Training die Einstiegs-Regel des RL-Agenten wählt */
export type KryptoRlEinstiegSignal = 'p' | 'pump' | 'hoch5' | 'v1m' | 'v5m' | 'ertrag';
export const KRYPTO_RL_EINSTIEG_NAMEN: Record<KryptoRlEinstiegSignal, { name: string; prozent: boolean }> = {
  p: { name: 'Grundsignal', prozent: false },
  pump: { name: '🚀 Pump', prozent: false },
  hoch5: { name: 'Hoch in 5 min', prozent: true },
  v1m: { name: '📈 Kurs in 1 min', prozent: true },
  v5m: { name: '📈 Kurs in 5 min', prozent: true },
  ertrag: { name: '💰 Ertrag', prozent: false },
};
/**
 * E246: gelernte Einstiegs-Regel des RL-Agenten – „kaufen, wenn <signal> ≥ <schwelle>“. Gewählt im Zeitraffer auf der ersten
 * Hälfte der Testdaten (bester Gewinn nach Gebühren mit dem gelernten Ausstieg), geprüft auf der zweiten Hälfte.
 */
export interface KryptoRlEinstieg {
  signal: KryptoRlEinstiegSignal;
  /** Wahrscheinlichkeit 0–1 (p, pump, ertrag) bzw. Prozent (hoch5, v1m, v5m) */
  schwelle: number;
  /** Anteil der Zeitpunkte der Wahl-Hälfte mit Signal ≥ Schwelle */
  anteil: number;
  wahl: { trades: number; gewinnSol: number };
  pruef: { trades: number; gewinnSol: number };
  /** Prüfhälfte bestätigt: genug Trades und Gewinn nach Gebühren > 0 */
  bestaetigt: boolean;
}

/** Was das Modell gerade zu einem Token rät */
export interface KryptoMusterRat {
  mint: string;
  symbol: string;
  /** Wahrscheinlichkeit, dass der Kurs erst um +zielProzent steigt, bevor er um −stopProzent fällt (im Horizont); E236: null, wenn das Grundsignal nicht aktiv ist */
  wahrscheinlichkeit: number | null;
  rat: 'kaufen' | 'halten' | 'raus';
  zeit: number;
  /** E236: 🚀 P(+50 % in 2 min, bevor −20 %) – null ohne aktives Modell */
  pump?: number | null;
  /** E236: 💥 P(−30 % in 2 min, bevor +20 %) – null ohne aktives Modell */
  absturz?: number | null;
  /** E236: erwartetes Hoch/Tief in % gegenüber jetzt (1 und 5 min) – Felder null, wenn das jeweilige Modell nicht aktiv ist */
  ausblick?: { hoch1: number | null; tief1: number | null; hoch5: number | null; tief5: number | null } | null;
  /** E236: Pump/Absturz kamen vom Früh-Modell (Token ≤ 90 s alt) */
  frueh?: boolean;
  /** E237: vorhergesagte Kursänderung in % je Horizont (KRYPTO_VERLAUF_SEK), null = Modell nicht aktiv */
  verlauf?: (number | null)[] | null;
  /** E237: Alarm – starker Anstieg oder Absturz steht bevor (aus Kursvorhersage oder Pump-/Absturz-Erkenner) */
  alarm?: 'anstieg' | 'absturz' | null;
}

/** E236: Schlüssel der einzelnen Muster-Modelle */
export type KryptoMusterSchluessel =
  | 'basis'
  | 'pump'
  | 'absturz'
  | 'hoch1'
  | 'tief1'
  | 'hoch5'
  | 'tief5'
  | 'fruehPump'
  | 'fruehAbsturz'
  // E237: Kursvorhersage – Kursänderung in % nach 5 s … 5 min (asymmetrischer Fehler: verpasster Absturz zählt mehr)
  | 'verlauf5s'
  | 'verlauf15s'
  | 'verlauf30s'
  | 'verlauf1m'
  | 'verlauf2m'
  | 'verlauf5m'
  // E243: Ertrags-Modell (Meta-Labeling) – lohnt sich ein Kauf JETZT nach allen Gebühren mit den Standard-Ausstiegen?
  | 'ertrag'
  | 'ertragWert';
/** E237: Horizonte der Kursvorhersage in Sekunden (Reihenfolge = MusterSignale.verlauf, KryptoMusterRat.verlauf) */
export const KRYPTO_VERLAUF_SEK = [5, 15, 30, 60, 120, 300] as const;
export const KRYPTO_MUSTER_MODELLE: { schluessel: KryptoMusterSchluessel; name: string; art: 'wahrscheinlichkeit' | 'wert' }[] = [
  { schluessel: 'basis', name: 'Grundsignal (+20 % vor −15 %, 5 min)', art: 'wahrscheinlichkeit' },
  { schluessel: 'pump', name: '🚀 Pump (+50 % vor −20 %, 2 min)', art: 'wahrscheinlichkeit' },
  { schluessel: 'absturz', name: '💥 Absturz (−30 % vor +20 %, 2 min)', art: 'wahrscheinlichkeit' },
  { schluessel: 'hoch1', name: 'Hoch in 1 min (%)', art: 'wert' },
  { schluessel: 'tief1', name: 'Tief in 1 min (%)', art: 'wert' },
  { schluessel: 'hoch5', name: 'Hoch in 5 min (%)', art: 'wert' },
  { schluessel: 'tief5', name: 'Tief in 5 min (%)', art: 'wert' },
  { schluessel: 'fruehPump', name: '🚀 Pump – Früh-Modell (Token ≤ 90 s)', art: 'wahrscheinlichkeit' },
  { schluessel: 'fruehAbsturz', name: '💥 Absturz – Früh-Modell (Token ≤ 90 s)', art: 'wahrscheinlichkeit' },
  { schluessel: 'verlauf5s', name: '📈 Kurs in 5 s (%)', art: 'wert' },
  { schluessel: 'verlauf15s', name: '📈 Kurs in 15 s (%)', art: 'wert' },
  { schluessel: 'verlauf30s', name: '📈 Kurs in 30 s (%)', art: 'wert' },
  { schluessel: 'verlauf1m', name: '📈 Kurs in 1 min (%)', art: 'wert' },
  { schluessel: 'verlauf2m', name: '📈 Kurs in 2 min (%)', art: 'wert' },
  { schluessel: 'verlauf5m', name: '📈 Kurs in 5 min (%)', art: 'wert' },
  { schluessel: 'ertrag', name: '💰 Ertrag – Trade im Plus nach Gebühren', art: 'wahrscheinlichkeit' },
  { schluessel: 'ertragWert', name: '💰 Ertrag je Trade nach Gebühren (%)', art: 'wert' },
];
/** E243: Ausstieg, mit dem das Ertrags-Label gerechnet wird (wie KRYPTO_STANDARD.ausstieg), Einsatz 0,5 SOL, 5 s Verzögerung */
export const KRYPTO_ERTRAG_HORIZONT_MIN = 120;

/** E236: Stand eines einzelnen Muster-Modells */
export interface KryptoMusterModellInfo {
  schluessel: KryptoMusterSchluessel;
  version: number;
  trainiert: string;
  aktiv: boolean;
  /** warum nicht aktiv (leer, wenn aktiv) */
  gruende: string[];
  beispiele: number;
  test: {
    beispiele: number;
    tokens: number;
    /** Wahrscheinlichkeits-Modelle */
    auc: number | null;
    aucUntergrenze: number | null;
    praezision: number | null;
    basis: number | null;
    /** Wert-Modelle: mittlerer absoluter Fehler in %-Punkten gegen den Median als Schätzung */
    fehler: number | null;
    fehlerBasis: number | null;
    /** E237 (nur verlauf*): bei großen Bewegungen (|Änderung| ≥ 10 %) Anteil mit richtiger Richtung der Vorhersage */
    richtung?: number | null;
    /** E237 (nur verlauf*): Alarme im Test – n = ausgelöst, treffer = Kurs bewegte sich danach mindestens halb so stark in diese Richtung */
    alarmAnstieg?: { n: number; treffer: number } | null;
    alarmFall?: { n: number; treffer: number } | null;
    /** E243 (nur ertrag): Kaufschwelle (gewählt auf der ersten Hälfte der Testdaten), auf der zweiten Hälfte: Trades ab
     *  Schwelle, mittlerer Ertrag je Trade (%) und zum Vergleich der mittlere Ertrag, wenn man jeden Zeitpunkt kaufte */
    schwelle?: number | null;
    trades?: number | null;
    ertragJeTrade?: number | null;
    ertragAlle?: number | null;
  };
  merkmale: { name: string; wichtigkeit: number }[];
  /** E239: Verlust auf Lern- und Testdaten nach `baum` Bäumen (Skala wie im Training; fehlt bei Läufen vor E239) */
  lernkurve?: KryptoLernkurvePunkt[];
}

/** E239: ein Punkt der Lernkurve – sinkt lern weiter, während test steigt, passt sich das Modell zu sehr an */
export interface KryptoLernkurvePunkt {
  baum: number;
  lern: number;
  test: number | null;
}

/** E239: eine Entscheidung des RL-Agenten im Zeitraffer (strukturiert, für Marker und Liste) */
export interface KryptoRlEntscheidungInfo {
  zeit: number;
  /** Ausführungskurs (SOL je Token) */
  preis: number;
  handlung: 'warten' | 'kaufen' | 'halb' | 'raus';
  /** q = beste erlaubte Handlung nach Q-Werten; regel = Lage nie geübt; sicherung = nur eine Handlung erlaubt */
  grund: 'q' | 'regel' | 'sicherung';
  q: { handlung: string; wert: number }[] | null;
  sicherung?: string;
  /** E246: Einstieg nach der gelernten Regel (Text, z. B. „📈 Kurs in 1 min +5,2 % ≥ +4,0 %“) */
  regel?: string;
  /** E247: Einsatz beim Kauf (Anteil, Sicherheit, erwarteter Kurs) */
  einsatz?: string;
  lage: { p: number | null; pump: number | null; absturz: number | null; v1m: number | null; v5m: number | null; alarm: 'anstieg' | 'absturz' | null; plusProzent: number | null; haltSek: number | null };
}
/** E239: ein abgeschlossener Beispiel-Trade aus dem Zeitraffer */
export interface KryptoRlBeispielTrade {
  mint: string;
  kauf: KryptoRlEntscheidungInfo;
  /** null = Ende der Aufzeichnung (zum letzten Kurs geschlossen) */
  verkauf: KryptoRlEntscheidungInfo | null;
  /** Zeitpunkt des Abschlusses */
  ende: number;
  halbVerkaeufe: number;
  haltSek: number;
  /** nach allen Gebühren */
  gewinnSol: number;
  /** E247: eingesetzt (SOL) */
  einsatzSol?: number;
}

export interface KryptoMusterStatus {
  /** Label-Definition, auf die das Modell trainiert ist */
  ziel: { zielProzent: number; stopProzent: number; horizontMin: number };
  modell: null | {
    version: number;
    trainiert: string;
    beispiele: number;
    /** Anteil positiver Beispiele (= Trefferquote, wenn man blind kauft) */
    positivAnteil: number;
    /** zeitlich getrennter Test auf den neuesten, NIE gesehenen Daten */
    test: { beispiele: number; auc: number; praezision: number | null; basis: number };
    /** nur aktive Modelle geben Rat (Test besser als Raten) */
    aktiv: boolean;
    merkmale: { name: string; wichtigkeit: number }[];
  };
  rl: null | {
    version: number;
    trainiert: string;
    episoden: number;
    /** Zeitraffer über die Testdaten (Paper-Maschine mit Gebühren) */
    zeitraffer: { trades: number; gewinnSol: number; trefferquote: number | null; pleiten: number; /** E247 */ eingesetztSol?: number };
    /** E247: derselbe Zeitraffer mit immer gleichem Einsatz (0,5 SOL) – Vergleich zur Staffel */
    flach?: { trades: number; gewinnSol: number; eingesetztSol: number } | null;
    /** E246: gelernte Einstiegs-Regel (fehlt bei älteren Läufen / ohne genug Testdaten) */
    einstieg?: KryptoRlEinstieg | null;
    /** E239 (nur /muster/verlauf, nicht im Status): Kapital über die Testdaten nach Abschluss-Zeit (≤ 300 Punkte), Start, Beispiel-Trades */
    kurve?: { zeit: number; kapitalSol: number }[];
    startSol?: number;
    einsatzSol?: number;
    beispiele?: KryptoRlBeispielTrade[];
  };
  training: { laeuft: boolean; /** in Prozent (0–100) */ fortschritt: number; letzter: string | null; naechster: string | null; fehler: string | null; dauerMs: number | null };
  daten: { ticks: number; tokens: number; von: string | null; bis: string | null };
  /** E241: Beispiel-Archiv (Zeitpunkte mit Merkmalen + Labels, bleiben nach dem Löschen der Ticks) */
  archiv?: { beispiele: number; tokens: number; von: string | null };
  /** E241: Beispiele des neuesten Laufs (Grundsignal) – wächst mit jedem Training, auch wenn das gültige Modell bleibt */
  letzterLauf?: { version: number; beispiele: number; testBeispiele: number; uebernommen: boolean } | null;
  /** Kurzbericht in Markdown (für den Hafenmeister) */
  bericht: string;
  /** E236: alle Modelle (basis entspricht `modell`) – das jeweils gültige je Schlüssel */
  modelle?: KryptoMusterModellInfo[];
}

/** E238: eine Zeile der Trainings-Konsole (t = ms seit Laufbeginn) */
export type KryptoKonsoleStufe = 'info' | 'gut' | 'warnung' | 'entscheidung';
export interface KryptoKonsoleZeile {
  t: number;
  stufe: KryptoKonsoleStufe;
  /** 'Dienst', 'Daten', 'Trennung', ein Modell-Schlüssel (basis, pump …), 'RL' oder 'Laufzeit' */
  bereich: string;
  text: string;
}
/** E238: Trainings-Konsole des Muster-Modells – GET /api/krypto/muster/konsole?version=&ab= */
export interface KryptoMusterKonsole {
  /** neueste zuerst (höchstens 20 + ein laufendes) */
  laeufe: { version: number; erstellt: string; dauerMs: number | null; fehler: string | null; aktivGeworden: string[]; laeuft?: boolean }[];
  /** Lauf dieser Zeilen (null = noch keiner) */
  version: number | null;
  /** läuft dieser Lauf gerade? (dann mit ab= nachladen) */
  laeuft: boolean;
  /** Zeilen ab Index `ab` */
  zeilen: KryptoKonsoleZeile[];
  /** so viele Zeilen hat der Lauf insgesamt (bisher) */
  gesamt: number;
}

/** E239: was ein Lauf mit einem Modell-Schlüssel gemacht hat */
export type KryptoMusterEntscheidung = 'uebernommen' | 'behaelt' | 'nicht_aktiv' | 'nicht_trainiert';
export interface KryptoMusterVerlaufModell {
  /** hat das Modell dieses Laufs den Test bestanden? */
  aktiv: boolean;
  auc: number | null;
  aucUntergrenze: number | null;
  fehler: number | null;
  fehlerBasis: number | null;
  entscheidung: KryptoMusterEntscheidung;
  /** bei 'behaelt': die weiter gültige Version */
  behaeltVersion?: number | null;
  /** Gründe (nicht aktiv) bzw. Testwerte (übernommen) */
  grund: string;
}
/** E239: ein Lauf im Verlauf über die Trainings */
export interface KryptoMusterVerlaufLauf {
  version: number;
  erstellt: string;
  dauerMs: number | null;
  fehler: string | null;
  laeuft?: boolean;
  aktivGeworden: string[];
  modelle: Partial<Record<KryptoMusterSchluessel, KryptoMusterVerlaufModell>>;
  rl: NonNullable<KryptoMusterStatus['rl']>['zeitraffer'] | null;
}
/** E239: GET /api/krypto/muster/verlauf?version= – alle Läufe (neueste zuerst) + Einzelheiten eines Laufs */
export interface KryptoMusterVerlauf {
  laeufe: KryptoMusterVerlaufLauf[];
  /** Einzelheiten des gewählten (bzw. neuesten gespeicherten) Laufs; null ohne gespeicherten Lauf */
  lauf: null | {
    version: number;
    erstellt: string;
    /** Modelle dieses Laufs (Reihenfolge KRYPTO_MUSTER_MODELLE; ältere Läufe können fehlen – je Schlüssel die letzten 10) */
    modelle: KryptoMusterModellInfo[];
    rl: KryptoMusterStatus['rl'];
  };
}

export interface KryptoWallet {
  adresse: string;
  /** null = ohne RPC nicht abrufbar */
  guthabenSol: number | null;
}

export interface KryptoLive {
  seit: string;
  /** so viel SOL darf der Bot höchstens einsetzen (Budget beim Scharfschalten) */
  budgetSol: number;
}

export interface KryptoBot {
  id: string;
  einstellung: KryptoEinstellung;
  modus: KryptoModus;
  status: KryptoBotStatus;
  erstellt: string;
  kennzahlen: KryptoKennzahlen;
  /** Equity je Stunde (für die Vergleichskurve) */
  kurve: [number, number][];
  /** eigenes, neu erzeugtes Wallet (null = Hauptschlüssel fehlt) */
  wallet: KryptoWallet | null;
  live: KryptoLive | null;
  /** Bilanz des letzten Paper-Abschnitts vor dem Scharfschalten */
  paperBilanz: KryptoKennzahlen | null;
  /** seit wann der aktuelle Abschnitt (Paper oder Live) läuft */
  abschnittSeit: string;
  /** E278: Gruppe (turnier: nur Paper, zählt nicht in die Grenzen der Flotte) */
  gruppe?: KryptoGruppe;
}

export interface KryptoBacktest {
  id: string;
  status: 'laeuft' | 'fertig' | 'fehler';
  fortschritt: number;
  von: string;
  bis: string;
  name: string;
  erstellt: string;
  fehler?: string;
  /** wie viele Tokens und Kurse in den Aufzeichnungen lagen */
  daten?: { tokens: number; kurse: number; rug: number };
  ergebnis?: {
    kennzahlen: KryptoKennzahlen;
    kurve: [number, number][];
    trades: KryptoTrade[];
    entscheidungen: { buy: number; hold: number; block: number };
    /** E237: wie gut die Aufzeichnung den Zeitraum abdeckt (fehlt bei Backtests von vor E237) */
    abdeckung?: KryptoBacktestAbdeckung;
    /** E237: Hinweise zur Aussagekraft (z. B. Muster-Rat abgeschaltet, alte Aufzeichnung ohne Kursänderung 5 min) */
    hinweise?: string[];
    /** E252: Lernstand des Lern-Bots nach dem Backtest */
    bandit?: KryptoWerft['bandit'];
    /** E290: Käufe per Last Call (nur Bots mit regeln.pflicht) */
    pflichtKaeufe?: number;
  };
}

/** E237: Abdeckung eines Backtests durch die Aufzeichnung */
export interface KryptoBacktestAbdeckung {
  /** Tokens, die im Zeitraum beobachtet werden konnten (entstanden ab Beginn minus maxAlterSek) */
  tokens: number;
  /** … davon mit mindestens einem Kurs, einem RugCheck-Bericht bzw. Echtzeit-Ticks */
  mitKurs: number;
  mitRug: number;
  mitStrom: number;
  /** Median der Abstände zwischen zwei Kursen desselben Tokens (s), null ohne Daten */
  kursAbstandSek: number | null;
  /** Anteil der Kurse ohne Kursänderung 5 min (Aufzeichnung von vor E237) */
  ohneAenderungProzent: number;
  /** Käufe, die zu Kursen mit Echtzeit-Ticks liefen (von allen Käufen) */
  kaeufeMitStrom: number;
  /** Positionen, die geschlossen wurden, weil die Aufzeichnung des Tokens endete (Verkauf zum letzten Kurs) */
  datenende: number;
  /** Käufe, die verfallen sind, weil nach der Verzögerung kein Kurs mehr kam */
  kaeufeVerfallen: number;
  /** Muster-Rat (musterGewicht/Alarm) im Backtest abgeschaltet */
  musterAus: boolean;
}

export interface KryptoKerze {
  zeit: number;
  o: number;
  h: number;
  l: number;
  c: number;
}

export interface KryptoPosition {
  id: string;
  mint: string;
  symbol: string;
  name: string;
  geoeffnet: number;
  einsatzSol: number;
  einstiegPreis: number;
  preis: number | null;
  wertSol: number | null;
  prozent: number | null;
  tpStufe: number;
}

export interface KryptoTrade {
  id: number;
  zeit: number;
  art: 'kauf' | 'verkauf' | 'fehlschlag';
  symbol: string;
  mint: string;
  sol: number;
  preis: number;
  gebuehrSol: number;
  slippageProzent: number;
  verzoegerungMs: number;
  grund: string;
  /** echte Transaktion (Live) */
  signatur?: string;
  /** nur Verkäufe: Gewinn der ganzen Position, wenn sie damit geschlossen ist */
  gewinnSol?: number;
  gewinnProzent?: number;
}

export interface KryptoEntscheidung {
  id: number;
  zeit: number;
  mint: string;
  symbol: string;
  aktion: 'buy' | 'hold' | 'block' | 'sell';
  sicherheit: number | null;
  grund: string;
  quelle: 'regeln' | 'llm' | 'code' | 'modell';
}

export type KryptoModulSchluessel =
  | 'rug'
  | 'dev'
  | 'bundle'
  | 'kol'
  | 'x'
  // E244: DexScreener-Boost/Profil und Socials (Pump.fun-Metadaten + DexScreener-Links)
  | 'hype'
  | 'socials'
  | 'holder'
  | 'volumen'
  | 'sniper'
  | 'groesse'
  | 'tp'
  | 'sl'
  | 'gate'
  // E252: Werft-Bausteine
  | 'kurve'
  | 'schwarm'
  | 'bandit';

export interface KryptoModul {
  schluessel: KryptoModulSchluessel;
  name: string;
  buchstabe: string;
  an: boolean;
  zeile: string;
  /** letztes Signal (ms) */
  zuletzt: number | null;
  /** gut / schlecht / neutral – Farbe des Aufleuchtens */
  ton: 'gut' | 'schlecht' | 'neutral';
}

export interface KryptoTokenPille {
  mint: string;
  symbol: string;
  prozent: number | null;
  gehalten: boolean;
}

export interface KryptoTerminal {
  bot: KryptoBot;
  jetzt: number;
  datenOnline: boolean;
  solUsd: number | null;
  /** E237: US-Dollar je Euro (EZB-Referenzkurs, vom Dorf ergänzt, 6 h zwischengespeichert) – null ohne Kurs */
  usdJeEur?: number | null;
  /** E238: von einem Agenten angelegt (vom Dorf ergänzt; fehlt = Leifs Bot) */
  von?: KryptoBotVon;
  kerzen: KryptoKerze[];
  /** FLAT = keine offene Position */
  lage: 'FLAT' | 'LONG';
  positionen: KryptoPosition[];
  trades: KryptoTrade[];
  entscheidungen: KryptoEntscheidung[];
  module: KryptoModul[];
  status: string;
  pillen: KryptoTokenPille[];
  /** Volumen (USD, 5 min) der meistgehandelten beobachteten Tokens */
  topVolumen: { symbol: string; usd: number; kaeufe: number; verkaeufe: number }[];
  /** Käufe/Verkäufe je Minute der letzten 30 min (aus beobachteten Tokens) */
  volumenBalken: { zeit: number; kaeufe: number; verkaeufe: number }[];
  /** X-Feed (nur mit Grok-Schlüssel) */
  xFeed: { zeit: number; account: string; symbol: string; text: string; stimmung: number }[];
  xHinweis: string | null;
  /** Gewinn je Stunde (Wien) heute, Index 0–23 */
  pnlStunden: (number | null)[];
  besterTradeSol: number | null;
  /** E232 */
  echtzeit?: KryptoEchtzeit | null;
  tokenKerzen?: KryptoTokenKerzen[];
  /** E233: Takt der Equity-Kerzen in `kerzen` */
  kerzenTakt?: KryptoKerzenTakt;
  /** E233: Käufe/Verkäufe im Zeitraum der Kerzen (für die Marker im Chart, höchstens 500) */
  chartTrades?: KryptoTrade[];
  /** E235: Rat des Muster-Modells zu gehaltenen und beobachteten Tokens (leer ohne aktives Modell) */
  musterRat?: KryptoMusterRat[];
  /** E252: Werft – Bausteine und Lernstand des Bots */
  werft?: KryptoWerft;
}

/** E252: Werft-Tafel im Terminal */
export interface KryptoWerft {
  /** aktive Bausteine in Worten (für die Kopfzeile) */
  bausteine: string[];
  /** je offene Position: Kurven-Fortschritt, effektive Ausstiege (Profil beim Kauf), Variante */
  positionen: { id: string; symbol: string; kurveProzent: number | null; stopProzent: number; trailingProzent: number; tpProzent: number[]; maxHaltMinuten: number; zeitStopp: string | null; variante: string | null; sigmaProzent: number | null; plusProzent: number | null }[];
  /** Tokens, die andere Bots der Flotte gerade gekauft haben (Schwarm) */
  schwarm: { mint: string; symbol: string; bots: number }[];
  /** Lern-Bot: Varianten mit Lernstand (Rendite je Trade nach Gebühren, %) */
  bandit: null | {
    vorwissen: number;
    trades: number;
    arme: { name: string; minPunkte: number; profil: string; n: number; mittelProzent: number; streuungProzent: number; ziehungen: number; letzteZiehung: number | null; besteWahrscheinlichkeit: number }[];
  };
}

/** E233: Kerzen-Takt der Bot-Equity im Terminal */
export const KRYPTO_KERZEN_TAKTE = ['5s', '15s', '1m', '5m', '15m'] as const;
export type KryptoKerzenTakt = (typeof KRYPTO_KERZEN_TAKTE)[number];
export const KRYPTO_KERZEN_MS: Record<KryptoKerzenTakt, number> = { '5s': 5_000, '15s': 15_000, '1m': 60_000, '5m': 300_000, '15m': 900_000 };

/** E232: Echtzeit-Kurse (Bonding Curve über den Solana-WebSocket von Leifs RPC) */
export interface KryptoEchtzeit {
  an: boolean;
  online: boolean;
  /** abonnierte Tokens */
  abos: number;
  /** Änderungen (≈ Trades) in der letzten Minute */
  ticksMinute: number;
  mbHeute: number;
  grenzeMb: number;
  grenzeErreicht: boolean;
  fehler: string | null;
}

/** E232: Kurs-Kerzen eines gehaltenen Tokens aus dem Echtzeit-Strom (5-Sekunden-Kerzen, letzte 10 min) */
export interface KryptoTokenKerzen {
  mint: string;
  symbol: string;
  kerzen: KryptoKerze[];
  kaeufe: number;
  verkaeufe: number;
  /** gehalten (offene Position dieses Bots) – sonst nur beobachtet */
  gehalten?: boolean;
  /** E237: Kursvorhersage ab der letzten Kerze (zeit in ms, Kurs in SOL) – leer ohne aktive Verlauf-Modelle */
  prognose?: { zeit: number; c: number }[];
  alarm?: 'anstieg' | 'absturz' | null;
}

export interface KryptoUebersicht {
  verbunden: boolean;
  /** Live möglich: RPC und Hauptschlüssel eingerichtet */
  liveMoeglich?: boolean;
  /** feste Auszahlungsadresse (am Server eingetragen) */
  auszahlung?: string | null;
  notaus: boolean;
  datenOnline: boolean;
  beobachtet: number;
  solUsd: number | null;
  /** E237: US-Dollar je Euro (EZB-Referenzkurs, vom Dorf ergänzt, 6 h zwischengespeichert) – null ohne Kurs */
  usdJeEur?: number | null;
  bots: KryptoBot[];
  fehler?: string;
  /** E232: null = kein RPC eingerichtet */
  echtzeit?: KryptoEchtzeit | null;
  /** E238: Bots, die Agenten angelegt haben (vom Dorf ergänzt) – alle übrigen sind Leifs */
  agentenBots?: { id: string; von: KryptoBotVon }[];
  /** E276/E277: Markt dex (beobachtete Pools, letzter Fehler) und X-Buzz (Abfragen/Kosten heute, Deckel) */
  dex?: KryptoDexStatus;
  /** E290: Einstellungen je Gruppe; llm (vom Dorf ergänzt): heute verbraucht je Gruppe und je Bot */
  gruppen?: Record<string, KryptoGruppenEinstellung & { llmHeuteUsd?: number; llmJeBotUsd?: Record<string, number> }>;
}

export interface KryptoDexStatus {
  beobachtet: number;
  fehler: string | null;
  solUsd: number | null;
  xbuzz: { eingerichtet: boolean; abfragenHeute: number; usdHeute: number; deckelUsd: number; fehler: string | null } | null;
}

/** E238: wer einen Agenten-Bot angelegt hat (RL-Bot → Muster-Meister, Name „HM …“ → Hafenmeister, sonst ein Agent) */
export type KryptoBotVon = 'hafenmeister' | 'muster-meister' | 'agent';
export const KRYPTO_BOT_VON: Record<KryptoBotVon, string> = { hafenmeister: '⚓ Hafenmeister', 'muster-meister': '🧠 Muster-Meister', agent: '🤖 Agent' };
/** E238: Zuordnung eines Agenten-Bots */
export function kryptoBotVon(e: { art?: string; name: string }): KryptoBotVon {
  if (e.art === 'rl') return 'muster-meister';
  if (e.name.startsWith('HM ')) return 'hafenmeister';
  return 'agent';
}

/** Vorgaben für einen neuen Bot – Paper Trading, vorsichtige Limits */
export const KRYPTO_STANDARD: KryptoEinstellung = {
  name: 'Neuer Bot',
  avatar: '🐟',
  art: 'regeln',
  prompt: '',
  startkapitalSol: 10,
  filter: {
    maxRugScore: 40,
    keineGefahr: true,
    minVolumenUsdM5: 3000,
    minKaeufeM5: 15,
    minKaufVerhaeltnis: 1.2,
    minAlterSek: 60,
    maxAlterSek: 1800,
    minMarketCapUsd: 5000,
    maxMarketCapUsd: 150000,
    maxDevProzent: 10,
    maxDevTokens24h: 3,
    minEchtzeitKaufVerhaeltnis: 0,
    maxTopHalterProzent: 20,
    minLiquiditaetSol: 5,
  },
  regeln: { minPunkte: 60, musterGewicht: 0, alarm: { anstiegProzent: 15, fallProzent: 10 }, musterSchicht: { an: false, fallProzent: 5 }, signale: { boost: false, socials: false, smart: false } },
  minSicherheit: 0.65,
  limits: { einsatzProTradeSol: 0.5, positionProzent: 5, maxTagesverlustSol: 2, maxOffen: 3, maxLlmProTag: 150 },
  ausstieg: {
    takeProfit: [
      { beiProzent: 50, verkaufProzent: 50 },
      { beiProzent: 150, verkaufProzent: 50 },
    ],
    stopLossProzent: 25,
    trailingProzent: 20,
    maxHaltMinuten: 120,
    notausEinzelverkaufProzent: 15,
  },
  simulation: { verzoegerungMs: 1500, prioritaetSol: 0.0005, fehlschlagProzent: 5, portalGebuehrProzent: 0.5 },
  slippageProzent: 15,
};

/** so lange muss ein Bot im Paper Trading gelaufen sein, bevor er scharf geschaltet werden darf */
export const KRYPTO_PAPER_MINDESTENS_STUNDEN = 24;

/** Die zwölf Prüfmodule im Kreis um den Kern */
export const KRYPTO_MODULE: { schluessel: KryptoModulSchluessel; name: string; buchstabe: string }[] = [
  { schluessel: 'rug', name: 'Rug-Filter', buchstabe: 'R' },
  { schluessel: 'dev', name: 'Dev-Check', buchstabe: 'D' },
  { schluessel: 'bundle', name: 'Bundle-Scan', buchstabe: 'B' },
  { schluessel: 'kol', name: 'Smart Money', buchstabe: 'K' },
  { schluessel: 'x', name: 'X-Sentiment', buchstabe: 'X' },
  { schluessel: 'hype', name: 'Boost & Profil', buchstabe: 'Y' },
  { schluessel: 'socials', name: 'Socials', buchstabe: 'O' },
  { schluessel: 'holder', name: 'Holder-Map', buchstabe: 'H' },
  { schluessel: 'volumen', name: 'Volume-Flow', buchstabe: 'V' },
  { schluessel: 'sniper', name: 'Sniper', buchstabe: 'S' },
  { schluessel: 'groesse', name: 'Positionsgröße', buchstabe: 'P' },
  { schluessel: 'tp', name: 'Take-Profit', buchstabe: 'T' },
  { schluessel: 'sl', name: 'Stop-Loss', buchstabe: 'L' },
  { schluessel: 'gate', name: 'Risk-Gate', buchstabe: 'G' },
  { schluessel: 'kurve', name: 'Kurven-Fortschritt', buchstabe: 'C' },
  { schluessel: 'schwarm', name: 'Schwarm', buchstabe: 'W' },
  { schluessel: 'bandit', name: 'Lern-Variante', buchstabe: 'A' },
];


// ---- E252: Werft – Lern-Bot, Bausteine, Vorlagen ---------------------------------------------------

/** E252: Standard-Varianten des Lern-Bots – von „schnell rein, schnell raus“ bis „laufen lassen“ */
export const KRYPTO_BANDIT_STANDARD: KryptoBandit = {
  vorwissen: 3,
  arme: [
    { name: 'Scalper', minPunkte: 55, takeProfit: [{ beiProzent: 15, verkaufProzent: 100 }], stopLossProzent: 10, trailingProzent: 8, maxHaltMinuten: 10 },
    { name: 'Schnell', minPunkte: 60, takeProfit: [{ beiProzent: 30, verkaufProzent: 60 }, { beiProzent: 60, verkaufProzent: 100 }], stopLossProzent: 15, trailingProzent: 12, maxHaltMinuten: 20 },
    { name: 'Mittel', minPunkte: 60, takeProfit: [{ beiProzent: 50, verkaufProzent: 50 }, { beiProzent: 150, verkaufProzent: 100 }], stopLossProzent: 25, trailingProzent: 20, maxHaltMinuten: 60 },
    { name: 'Läufer', minPunkte: 65, takeProfit: [{ beiProzent: 100, verkaufProzent: 40 }, { beiProzent: 300, verkaufProzent: 100 }], stopLossProzent: 30, trailingProzent: 30, maxHaltMinuten: 180 },
    { name: 'Wählerisch', minPunkte: 75, takeProfit: [{ beiProzent: 40, verkaufProzent: 50 }, { beiProzent: 120, verkaufProzent: 100 }], stopLossProzent: 20, trailingProzent: 15, maxHaltMinuten: 60 },
    { name: 'Breit', minPunkte: 45, takeProfit: [{ beiProzent: 25, verkaufProzent: 100 }], stopLossProzent: 12, trailingProzent: 10, maxHaltMinuten: 15 },
  ],
};

/** E252: Vorlagen für neue Bots (App-Formular und hafen_vorlagen) – wird über KRYPTO_STANDARD gelegt */
export interface KryptoVorlage {
  schluessel: string;
  name: string;
  avatar: string;
  kurz: string;
  idee: string;
  einstellung: (basis: KryptoEinstellung) => KryptoEinstellung;
}
const tief = <T,>(x: T): T => JSON.parse(JSON.stringify(x)) as T;
export const KRYPTO_VORLAGEN: KryptoVorlage[] = [
  {
    schluessel: 'abschluss',
    name: 'Abschluss-Jäger',
    avatar: '🎓',
    kurz: 'Kurve 60–95 % voll, starker Kaufdruck – reitet den Weg zum Abschluss',
    idee: 'Tokens, deren Bonding Curve schon weit gefüllt ist, haben die erste Rug-Welle überlebt. Kauf nur mit echtem Kaufdruck der letzten 60 s, enger Stopp nach Schwankung, raus spätestens nach 30 min oder wenn es nach 8 min nicht läuft.',
    einstellung: (b) => {
      const e = tief(b);
      e.name = 'Abschluss-Jäger';
      e.avatar = '🎓';
      e.art = 'regeln';
      e.filter = { ...e.filter, kurveMinProzent: 60, kurveMaxProzent: 95, maxAlterSek: 3 * 3600, minMarketCapUsd: 20_000, maxMarketCapUsd: 90_000, minLiquiditaetSol: 25, minEchtzeitKaufVerhaeltnis: 1.3 };
      e.regeln = { ...e.regeln, minPunkte: 55 };
      e.ausstieg = { ...e.ausstieg, takeProfit: [{ beiProzent: 25, verkaufProzent: 50 }, { beiProzent: 60, verkaufProzent: 100 }], volatil: { an: true, slFaktor: 1.5, tpFaktor: 2.5 }, zeitStopp: { minuten: 8, minPlusProzent: 3 }, maxHaltMinuten: 30 };
      return e;
    },
  },
  {
    schluessel: 'schwarm',
    name: 'Schwarm-Folger',
    avatar: '🐝',
    kurz: 'kauft erst, wenn mindestens 2 andere Bots der Flotte schon drin sind',
    idee: 'Mehrere unabhängige Bots, die denselben Token wollen, sind ein stärkeres Signal als einer. Der Schwarm-Folger kommt später rein, nimmt Gewinne früh mit und hält kurz.',
    einstellung: (b) => {
      const e = tief(b);
      e.name = 'Schwarm-Folger';
      e.avatar = '🐝';
      e.art = 'regeln';
      e.regeln = { ...e.regeln, minPunkte: 55, schwarm: { an: true, minBots: 2, minuten: 10, pflicht: true } };
      e.ausstieg = { ...e.ausstieg, takeProfit: [{ beiProzent: 20, verkaufProzent: 60 }, { beiProzent: 50, verkaufProzent: 100 }], stopLossProzent: 15, trailingProzent: 12, maxHaltMinuten: 25, zeitStopp: { minuten: 6, minPlusProzent: 2 } };
      return e;
    },
  },
  {
    schluessel: 'volatil',
    name: 'Volatil-Momentum',
    avatar: '🌊',
    kurz: 'Momentum mit Stopps nach Schwankung statt festen Prozenten',
    idee: 'Feste Stopps sind bei ruhigen Tokens zu weit und bei wilden zu eng. Dieser Bot misst die Schwankung der letzten 2 min und legt Stopp, Trailing und Take-Profit danach fest – dazu ein Zeit-Stopp gegen tote Trades.',
    einstellung: (b) => {
      const e = tief(b);
      e.name = 'Volatil-Momentum';
      e.avatar = '🌊';
      e.art = 'regeln';
      e.filter = { ...e.filter, minEchtzeitKaufVerhaeltnis: 1.5, minKaufVerhaeltnis: 1.4 };
      e.regeln = { ...e.regeln, minPunkte: 62 };
      e.ausstieg = { ...e.ausstieg, volatil: { an: true, slFaktor: 2, tpFaktor: 3 }, zeitStopp: { minuten: 5, minPlusProzent: 2 }, maxHaltMinuten: 45 };
      return e;
    },
  },
  {
    schluessel: 'lerner',
    name: 'Bandit-Lerner',
    avatar: '🎰',
    kurz: 'probiert 6 Varianten aus und setzt immer öfter die, die nach Gebühren am meisten bringt',
    idee: 'Statt einer festen Strategie hat der Lern-Bot mehrere Varianten (Einstiegsschwelle + Ausstiegsprofil). Nach jedem geschlossenen Trade lernt er (Thompson Sampling) – gute Varianten werden häufiger gezogen, schlechte seltener, ganz verschwinden sie nie.',
    einstellung: (b) => {
      const e = tief(b);
      e.name = 'Bandit-Lerner';
      e.avatar = '🎰';
      e.art = 'bandit';
      e.bandit = tief(KRYPTO_BANDIT_STANDARD);
      e.limits = { ...e.limits, maxOffen: 4 };
      return e;
    },
  },
];
