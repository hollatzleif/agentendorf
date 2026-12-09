// E227: HTTP-Schnittstelle des Kryptowerks – nur im internen Netz, nur mit KRYPTO_GEHEIMNIS (Bearer).
// Das Dorf reicht Leifs Klicks durch; die App spricht nie direkt mit dem Kryptowerk.
import crypto from 'node:crypto';
import Fastify, { type FastifyInstance } from 'fastify';
import { z } from 'zod';
import { ZodError } from 'zod';
import { KRYPTO_GRUPPEN, KRYPTO_KERZEN_TAKTE, type KryptoDexStatus } from '@dorf/shared';
import { KryptoFehler, type Kryptowerk } from './motor.js';
import type { Backtests } from './backtest.js';
import type { MusterDienst } from './muster/dienst.js';
import { cpuProfil } from './diagnose.js';
import type { DexMarkt } from './dex.js';
import type { XBuzz } from './xbuzz.js';

export function kryptoServer(werk: Kryptowerk, geheimnis: string, backtests?: Backtests, muster?: MusterDienst, dex?: { dexMarkt?: DexMarkt; xbuzz?: XBuzz }): FastifyInstance {
  if (geheimnis.length < 32) throw new Error('KRYPTO_GEHEIMNIS fehlt oder ist zu kurz');
  // E278: Massenanlage (50 Bots mit Persönlichkeit) braucht mehr als 64 KB
  const app = Fastify({ logger: false, bodyLimit: 1024 * 1024 });
  const soll = Buffer.from(`Bearer ${geheimnis}`);
  app.addHook('onRequest', async (req, reply) => {
    if (req.url === '/gesund') return;
    const ist = Buffer.from(req.headers.authorization ?? '');
    if (ist.length !== soll.length || !crypto.timingSafeEqual(ist, soll)) return reply.code(401).send({ fehler: 'nicht erlaubt' });
  });
  app.setErrorHandler((e, _req, reply) => {
    if (e instanceof KryptoFehler) return reply.code(e.status).send({ fehler: e.message });
    if (e instanceof ZodError) return reply.code(400).send({ fehler: e.issues.map((i) => `${i.path.join('.') || 'Eingabe'}: ${i.message}`).join('; ') });
    return reply.code(500).send({ fehler: (e as Error).message });
  });
  const Id = z.object({ id: z.string().uuid() });

  app.get('/gesund', async () => ({ ok: true }));
  // E276/E277: Markt dex und X-Buzz im Überblick
  const dexStatus = (): KryptoDexStatus => ({ beobachtet: dex?.dexMarkt?.beobachtet ?? 0, fehler: dex?.dexMarkt?.fehler ?? null, solUsd: dex?.dexMarkt?.solUsd() ?? null, xbuzz: dex?.xbuzz?.status() ?? null });
  app.get('/uebersicht', async () => ({ ...werk.uebersicht(), dex: dexStatus() }));
  app.get('/dex/status', async () => dexStatus());
  // E249: CPU-Profil + Zähler (Text) – für die Fehlersuche auf dem Server (docker exec … /diagnose)
  app.get('/diagnose', async (req, reply) => {
    const sek = z.object({ sek: z.coerce.number().int().min(1).max(120).default(20) }).parse(req.query).sek;
    const vorher = werk.zaehlerStand();
    const profil = await cpuProfil(sek * 1000);
    const nachher = werk.zaehlerStand();
    const z2 = Object.entries(nachher).map(([k, v]) => `${k}: ${typeof v === 'number' && typeof vorher[k] === 'number' && k.startsWith('summe') ? `${v - (vorher[k] as number)} in ${sek} s` : v}`);
    const tr = muster?.trainingStand;
    if (tr) z2.push(`Muster-Training: ${tr.laeuft ? `läuft (${tr.fortschritt} %)` : 'läuft nicht'}`);
    return reply.type('text/plain; charset=utf-8').send(`${z2.join('\n')}\n\n${profil}\n`);
  });
  app.post('/bots', async (req) => {
    const b = z.object({ einstellung: z.unknown(), modus: z.unknown().optional(), gruppe: z.string().max(20).optional(), starten: z.boolean().optional() }).parse(req.body);
    return werk.anlegen(b.einstellung, b.modus ?? 'paper', { gruppe: b.gruppe, starten: b.starten });
  });
  // E278: viele Bots auf einmal (Ergebnis je Eintrag – ein fehlerhafter hält die anderen nicht auf)
  app.post('/bots/stapel', async (req) => {
    const b = z.object({ gruppe: z.string().max(20).optional(), bots: z.array(z.object({ einstellung: z.unknown(), starten: z.boolean().optional() })).min(1).max(50) }).parse(req.body);
    return {
      ergebnisse: b.bots.map((x) => {
        try {
          return { ok: true as const, bot: werk.anlegen(x.einstellung, 'paper', { gruppe: b.gruppe, starten: x.starten }) };
        } catch (e) {
          const meldung = e instanceof ZodError ? e.issues.map((i) => `${i.path.join('.') || 'Eingabe'}: ${i.message}`).join('; ') : (e as Error).message;
          return { ok: false as const, fehler: meldung.slice(0, 500) };
        }
      }),
    };
  });
  // E278: alle Bots einer Gruppe starten/pausieren
  app.post('/gruppen/:gruppe/status', async (req) => {
    const g = z.object({ gruppe: z.string().max(20) }).parse(req.params).gruppe;
    const status = z.object({ status: z.enum(['laeuft', 'pausiert']) }).parse(req.body).status;
    const ids = werk.uebersicht().bots.filter((x) => x.gruppe === g).map((x) => x.id);
    if (!ids.length) throw new KryptoFehler(404, `Keine Bots in der Gruppe ${g}`);
    for (const id of ids) werk.statusSetzen(id, status);
    return { gruppe: g, status, bots: ids.length };
  });
  // E290: Einstellungen einer Gruppe (Crowd-Cap, Rundenlänge, LLM-Deckel) – PUT führt Teile zusammen und prüft streng
  app.get('/gruppen/:gruppe/einstellung', async (req) => werk.gruppenEinstellung(z.object({ gruppe: z.enum(KRYPTO_GRUPPEN) }).parse(req.params).gruppe));
  app.put('/gruppen/:gruppe/einstellung', async (req) => werk.gruppeEinstellen(z.object({ gruppe: z.enum(KRYPTO_GRUPPEN) }).parse(req.params).gruppe, z.object({ einstellung: z.unknown() }).parse(req.body).einstellung));
  app.put('/bots/:id', async (req) => werk.aendern(Id.parse(req.params).id, z.object({ einstellung: z.unknown() }).parse(req.body).einstellung));
  app.post('/bots/:id/status', async (req) => werk.statusSetzen(Id.parse(req.params).id, z.object({ status: z.enum(['laeuft', 'pausiert']) }).parse(req.body).status));
  app.delete('/bots/:id', async (req) => {
    werk.loeschen(Id.parse(req.params).id);
    return { ok: true };
  });
  app.get('/bots/:id/terminal', async (req) => werk.terminal(Id.parse(req.params).id, z.object({ takt: z.enum(KRYPTO_KERZEN_TAKTE).default('15m') }).parse(req.query).takt));
  app.get('/bots/:id/protokoll', async (req) => {
    const q = z.object({ vor: z.coerce.number().int().positive().optional(), anzahl: z.coerce.number().int().min(1).max(500).optional() }).parse(req.query);
    return werk.protokoll(Id.parse(req.params).id, q);
  });
  // E228: scharf schalten (Passwort/TOTP prüft das Dorf vorher), entschärfen, auszahlen (nur an die feste Adresse)
  app.post('/bots/:id/scharf', async (req) => werk.scharfSchalten(Id.parse(req.params).id, z.object({ budgetSol: z.number().finite() }).parse(req.body)));
  app.post('/bots/:id/lernstand/zuruecksetzen', async (req) => werk.lernstandZuruecksetzen(Id.parse(req.params).id));
  app.post('/bots/:id/entschaerfen', async (req) => werk.entschaerfen(Id.parse(req.params).id));
  app.post('/bots/:id/auszahlen', async (req) => werk.auszahlen(Id.parse(req.params).id));
  app.get('/backtests', async () => {
    if (!backtests) throw new KryptoFehler(503, 'Backtest nicht verfügbar');
    const iso = (b: { von: number | null; bis: number | null }) => ({ von: b.von ? new Date(b.von).toISOString() : null, bis: b.bis ? new Date(b.bis).toISOString() : null });
    // E278: dex hat eigene Aufzeichnungen (dex_kurse) – eigener Bereich
    return { bereich: iso(backtests.bereich()), bereichDex: iso(backtests.bereich('dex')), jobs: backtests.liste() };
  });
  app.post('/backtests', async (req) => {
    if (!backtests) throw new KryptoFehler(503, 'Backtest nicht verfügbar');
    const b = z.object({ einstellung: z.unknown(), vonStunden: z.number().min(0.2).max(24 * 30).optional(), lernenFuer: z.string().uuid().optional() }).parse(req.body);
    // „die letzten N Stunden“ zählen vom Ende der Aufzeichnung DESSELBEN Markts
    const markt = (b.einstellung as { markt?: unknown } | null)?.markt === 'dex' ? 'dex' : 'pumpfun';
    const bis = backtests.bereich(markt).bis ?? Date.now();
    return backtests.starten(b.einstellung, { ...(b.vonStunden ? { von: bis - b.vonStunden * 3_600_000 } : {}), ...(b.lernenFuer ? { lernenFuer: b.lernenFuer } : {}) });
  });
  app.get('/backtests/:id', async (req) => {
    if (!backtests) throw new KryptoFehler(503, 'Backtest nicht verfügbar');
    return backtests.hole(Id.parse(req.params).id);
  });
  // E235: Muster-Modell – Status/Bericht und Training auf Wunsch (409, wenn es schon läuft)
  app.get('/muster', async () => {
    if (!muster) throw new KryptoFehler(503, 'Muster-Modell nicht verfügbar');
    return muster.status();
  });
  app.post('/muster/training', async () => {
    if (!muster) throw new KryptoFehler(503, 'Muster-Modell nicht verfügbar');
    return muster.trainingStarten();
  });
  // E238: Trainings-Konsole – ohne version das laufende bzw. letzte Training; ab = ab dieser Zeile (live nachladen)
  app.get('/muster/konsole', async (req) => {
    if (!muster) throw new KryptoFehler(503, 'Muster-Modell nicht verfügbar');
    const q = z.object({ version: z.coerce.number().int().positive().optional(), ab: z.coerce.number().int().min(0).optional() }).parse(req.query);
    return muster.konsoleLesen(q);
  });
  // E239: Verlauf über die Trainings (+ Einzelheiten eines Laufs: Lernkurven, Merkmale, RL-Zeitraffer)
  app.get('/muster/verlauf', async (req) => {
    if (!muster) throw new KryptoFehler(503, 'Muster-Modell nicht verfügbar');
    const q = z.object({ version: z.coerce.number().int().positive().optional() }).parse(req.query);
    return muster.verlaufLesen(q);
  });
  app.post('/notaus', async (req) => {
    werk.notausAusloesen(z.object({ grund: z.string().max(100).optional() }).parse(req.body ?? {}).grund ?? 'Not-Aus');
    return werk.uebersicht();
  });
  app.post('/notaus/aufheben', async () => {
    werk.notausAufheben();
    return werk.uebersicht();
  });
  return app;
}
