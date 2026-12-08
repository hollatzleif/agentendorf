// E276: Backtest im eigenen Thread. Öffnet die Krypto-DB NUR LESEND (eigene Verbindung, WAL), rechnet mit derselben Maschine
// wie das Paper (backtestRechnen) und meldet Fortschritt/Ergebnis an das Kryptowerk. Geschrieben wird hier nie.
import { parentPort, workerData } from 'node:worker_threads';
import Database from 'better-sqlite3';
import type { KryptoEinstellung } from '@dorf/shared';
import { backtestRechnen } from './backtest.js';

const d = workerData as { dbPfad: string; e: KryptoEinstellung; von: number; bis: number; schrittMs?: number };
const port = parentPort!;
const db = new Database(d.dbPfad, { readonly: true, fileMustExist: true });
db.pragma('busy_timeout = 5000');
backtestRechnen(db, d.e, d.von, d.bis, {
  schrittMs: d.schrittMs,
  fortschritt: (prozent, daten) => port.postMessage({ art: 'fortschritt', prozent, daten }),
})
  .then((r) => port.postMessage({ art: 'fertig', r }))
  .catch((e: Error) => port.postMessage({ art: 'fehler', meldung: e.message }))
  .finally(() => db.close());
