// E227: Einstieg des Kryptowerk-Containers (gleiches Image wie das Dorf, eigener Prozess, eigene Datenbank).
// Kein Vault, keine Dorf-Geheimnisse – nur KRYPTO_GEHEIMNIS. Bewertungen mit LLM laufen über das Dorf (interner Port).
import { monitorEventLoopDelay } from 'node:perf_hooks';
import path from 'node:path';
import fs from 'node:fs';
import { z } from 'zod';
import { systemUhr } from './uhr.js';
import { Kryptowerk, kryptoDb, type LlmAntwort } from './krypto/motor.js';
import { DexScreener, Metadaten, PumpPortal, RugCheck } from './krypto/quellen.js';
import { SmartMoney } from './krypto/smart.js';
import { kryptoServer } from './krypto/server.js';
import { WalletTresor, istAdresse } from './krypto/wallet.js';
import { LiveAusfuehrer } from './krypto/ausfuehrung.js';
import { Backtests } from './krypto/backtest.js';
import { KurveStrom, wssAusRpc } from './krypto/strom.js';
import { MusterDienst } from './krypto/muster/dienst.js';
import { DexApi, DexMarkt } from './krypto/dex.js';
import { XBuzz } from './krypto/xbuzz.js';

const geheimnis = process.env.KRYPTO_GEHEIMNIS ?? '';
const daten = process.env.KRYPTO_DATEN ?? '/krypto';
const dorf = process.env.DORF_INTERN_URL ?? 'http://dorf:3001';
fs.mkdirSync(daten, { recursive: true });
const db = kryptoDb(path.join(daten, 'krypto.db'));
const log = (t: string) => console.warn(`[kryptowerk] ${t}`);
// E228: Wallets (Hauptschlüssel nur in krypto.env), echte Ausführung nur mit RPC, Auszahlung nur an die feste Adresse
const tresor = new WalletTresor(db, process.env.KRYPTO_HAUPTSCHLUESSEL);
const rpcUrl = process.env.KRYPTO_RPC_URL?.trim();
const auszahlung = process.env.KRYPTO_AUSZAHLUNG?.trim();

// Verwaltung auf dem Server (dorf krypto-export): Schlüssel eines Wallets im Phantom-Format, dann Ende
if (process.argv[2] === 'wallets' || process.argv[2] === 'export') {
  if (process.argv[2] === 'wallets') for (const w of tresor.liste()) console.log(`${w.adresse}  ${w.botId}`);
  else {
    const adr = process.argv[3] ?? '';
    if (!istAdresse(adr)) {
      console.error('Aufruf: export <Wallet-Adresse>');
      process.exit(1);
    }
    console.log(tresor.exportieren(adr));
  }
  db.close();
  process.exit(0);
}

const Antwort = z.object({ action: z.enum(['buy', 'sell', 'hold']), token: z.string(), confidence: z.number(), reason: z.string() });

let werk: Kryptowerk;
// E232: Echtzeit-Kurse über den WebSocket desselben RPC (Helius: Standard-WebSockets im kostenlosen Tarif); KRYPTO_ECHTZEIT=aus schaltet ab
const wss = rpcUrl && process.env.KRYPTO_ECHTZEIT !== 'aus' ? wssAusRpc(rpcUrl) : null;
const grenzeMb = Number(process.env.KRYPTO_ECHTZEIT_MB_TAG ?? '') || undefined;
const strom = wss ? new KurveStrom({ url: wss, tick: (m, s, z) => werk.kurveTick(m, s, z), log, ...(grenzeMb ? { grenzeMb } : {}) }) : undefined;
// E235: Muster-Modell + RL-Agent – Training alle KRYPTO_MUSTER_STUNDEN (Standard 5) Stunden, erstes 10 min nach dem Start
const muster = new MusterDienst({ db, uhr: systemUhr, stunden: Number(process.env.KRYPTO_MUSTER_STUNDEN ?? '') || 5, log });
// E276: Markt dex (DexScreener + GeckoTerminal, nur solange ein dex-Bot läuft); E277: X-Buzz nur mit X_BEARER_TOKEN (krypto.env)
const dexMarkt = new DexMarkt({ db, api: new DexApi(), jetzt: () => systemUhr.jetzt(), log });
const xbuzz = new XBuzz({ db, jetzt: () => systemUhr.jetzt(), token: process.env.X_BEARER_TOKEN?.trim() || undefined, tagesUsd: Number(process.env.KRYPTO_X_TAGES_USD ?? '') || 1, preisUsd: Number(process.env.KRYPTO_X_PREIS_USD ?? '') || undefined, log });
const portal = new PumpPortal({ neu: (t, zeit) => werk.neuerToken(t, zeit), log });
werk = new Kryptowerk({
  db,
  uhr: systemUhr,
  dex: new DexScreener(),
  rug: new RugCheck(),
  portal,
  log,
  tresor,
  muster,
  dexMarkt,
  xbuzz,
  // E244: Pump.fun-Metadaten (nur IPFS über gateway.pinata.cloud) und Smart Money über Leifs Helius-RPC (eigene Tagesgrenze)
  metadaten: new Metadaten(),
  smart: new SmartMoney({ db, rpcUrl: rpcUrl ?? null, creditsTag: Number(process.env.KRYPTO_SMART_CREDITS_TAG ?? '') || undefined }),
  ...(strom ? { strom } : {}),
  ...(rpcUrl && /^https:\/\//.test(rpcUrl) && tresor.bereit ? { live: LiveAusfuehrer.mitRpcUrl(tresor, rpcUrl) } : {}),
  ...(auszahlung ? { auszahlung } : {}),
  llm: async (a): Promise<LlmAntwort> => {
    const r = await fetch(`${dorf}/intern/krypto/bewerten`, {
      method: 'POST',
      headers: { authorization: `Bearer ${geheimnis}`, 'content-type': 'application/json' },
      body: JSON.stringify(a),
      signal: AbortSignal.timeout(60_000),
    });
    const j = (await r.json().catch(() => ({}))) as { fehler?: string };
    if (!r.ok) throw new Error(j.fehler ?? `Dorf antwortet mit ${r.status}`);
    return Antwort.parse(j);
  },
});
// E276: Backtests im eigenen Thread (gebaut nach dist/krypto/backtest-worker.js); ohne die Datei (Entwicklung mit tsx) wie bisher im Prozess
const workerDatei = new URL('./krypto/backtest-worker.js', import.meta.url);
const backtests = new Backtests({
  db,
  ...(fs.existsSync(workerDatei) ? { worker: { datei: workerDatei, dbPfad: path.join(daten, 'krypto.db'), speicherMb: Number(process.env.KRYPTO_BACKTEST_MB ?? '') || 384 } } : {}),
});
const app = kryptoServer(werk, geheimnis, backtests, muster, { dexMarkt, xbuzz });
if (!tresor.bereit) log('Hauptschlüssel fehlt – Bots bekommen kein Wallet, Live ist aus (dorf deploy legt ihn an).');
if (!xbuzz.eingerichtet) log('Kein X_BEARER_TOKEN – X-Buzz ist aus (dorf krypto-x-einrichten); Bots, die ihn brauchen, bleiben in Cash.');
if (!rpcUrl) log('Kein RPC – Live und Echtzeit-Kurse sind aus (dorf krypto-rpc).');
werk.starten();
muster.starten();
await app.listen({ host: '0.0.0.0', port: Number(process.env.PORT ?? 4300) });
log('bereit');
// E248: Hängt die Ereignisschleife (Rechnen im Takt, Training), meldet das Log es – sonst sieht man nur Timeouts nach draußen und ein
// „nicht erreichbar“ im Dorf. Alle 10 min, nur wenn eine Verzögerung über 2 s lag.
const schleife = monitorEventLoopDelay({ resolution: 50 });
schleife.enable();
setInterval(() => {
  const max = schleife.max / 1e6;
  if (max > 2000) log(`Ereignisschleife hing bis ${(max / 1000).toFixed(1)} s (99 %: ${(schleife.percentile(99) / 1e6).toFixed(0)} ms, Mittel ${(schleife.mean / 1e6).toFixed(0)} ms) in den letzten 10 min`);
  schleife.reset();
}, 10 * 60_000).unref();
const ende = () => {
  muster.beenden();
  werk.beenden();
  void app.close().then(() => {
    db.close();
    process.exit(0);
  });
};
process.on('SIGTERM', ende);
process.on('SIGINT', ende);
