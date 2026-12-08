import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { KRYPTO_STANDARD, type KryptoEinstellung } from '@dorf/shared';
import { kryptoDb } from '../src/krypto/motor.js';
import { Backtests } from '../src/krypto/backtest.js';

/**
 * E276: Ein Backtest über viele Stunden hat das Kryptowerk minutenlang blockiert (gleicher Prozess). Jetzt rechnet er in
 * einem eigenen Thread mit Speicherdeckel; Hauptprozess (API, Takt) bleibt frei, die Abfrage per id antwortet sofort.
 */
const WORKER = { datei: new URL('../src/krypto/backtest-worker.ts', import.meta.url), execArgv: ['--import', 'tsx'] };
const T0 = Date.UTC(2026, 11, 1, 8, 0, 0);

function datenbank(minuten: number, tokens: number) {
  const ordner = fs.mkdtempSync(path.join(os.tmpdir(), 'bt-worker-'));
  const pfad = path.join(ordner, 'krypto.db');
  const db = kryptoDb(pfad);
  const tok = db.prepare('INSERT INTO tokens (mint, symbol, name, erstellt, creator, dev_token) VALUES (?, ?, ?, ?, ?, ?)');
  const kurs = db.prepare('INSERT OR REPLACE INTO kurse (mint, zeit, preis_sol, marktwert_usd, vol_m5, kaeufe_m5, verkaeufe_m5, dex) VALUES (?, ?, ?, ?, ?, ?, ?, ?)');
  db.transaction(() => {
    for (let i = 0; i < tokens; i++) {
      const mint = `M${String(i).padStart(39, '0')}pump`;
      const start = T0 + (i % minuten) * 60_000;
      tok.run(mint, `T${i}`, `T${i}`, start, `C${i}`, 1e7);
      for (let t = 0; t < 30; t++) kurs.run(mint, start + 20_000 + t * 10_000, 3e-8 * (1 + 0.01 * Math.sin(i + t)), 5000, 9000, 60, 20, 'pumpfun');
    }
  })();
  return { db, pfad };
}

const einstellung = (): KryptoEinstellung => ({ ...structuredClone(KRYPTO_STANDARD), name: 'Worker' });

describe('E276: Backtest im Worker', () => {
  it('rechnet im eigenen Thread – Hauptprozess bleibt frei, Abfrage antwortet sofort, Ergebnis wie im Prozess', async () => {
    const { db, pfad } = datenbank(90, 1500);
    const imProzess = new Backtests({ db, jetzt: () => T0 });
    const a = await imProzess.fertig(imProzess.starten(einstellung()).id);
    expect(a.status).toBe('fertig');

    const bt = new Backtests({ db, jetzt: () => T0, worker: { ...WORKER, dbPfad: pfad } });
    const job = bt.starten(einstellung());
    // während er rechnet: Ereignisschleife des Hauptprozesses messen
    let groessteLuecke = 0;
    let zuletzt = performance.now();
    const t = setInterval(() => {
      const jetzt = performance.now();
      groessteLuecke = Math.max(groessteLuecke, jetzt - zuletzt);
      zuletzt = jetzt;
      const s = performance.now();
      bt.hole(job.id); // Abfrage per id
      expect(performance.now() - s).toBeLessThan(20);
    }, 10);
    let b;
    while ((b = bt.hole(job.id)).status === 'laeuft') await new Promise((r) => setTimeout(r, 20));
    clearInterval(t);
    expect(b.status, b.fehler).toBe('fertig');
    expect(groessteLuecke).toBeLessThan(250);
    expect(b.daten).toEqual(a.daten);
    expect(b.ergebnis!.kennzahlen).toEqual(a.ergebnis!.kennzahlen);
    expect(b.ergebnis!.entscheidungen).toEqual(a.ergebnis!.entscheidungen);
    db.close();
  }, 120_000);

  it('Speichergrenze oder Absturz beendet nur den Backtest (fehler), nicht das Kryptowerk', async () => {
    const { db, pfad } = datenbank(30, 50);
    const bt = new Backtests({ db, jetzt: () => T0, worker: { ...WORKER, dbPfad: path.join(path.dirname(pfad), 'gibt-es-nicht.db') } });
    const j = await bt.fertig(bt.starten(einstellung()).id);
    expect(j.status).toBe('fehler');
    expect(j.fehler).toBeTruthy();
    // danach geht ein neuer Backtest wieder
    const bt2 = new Backtests({ db, jetzt: () => T0, worker: { ...WORKER, dbPfad: pfad, zeitMs: 1 } });
    const k = await bt2.fertig(bt2.starten(einstellung()).id);
    expect(k.status).toBe('fehler');
    expect(k.fehler).toMatch(/abgebrochen/);
    db.close();
  }, 60_000);
});
