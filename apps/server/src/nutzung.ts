import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import type { Ausgeblendet, NutzungEintrag } from '@dorf/shared';
import type { DB } from './db.js';
import type { LiveHub } from './live.js';
import type { Uhr } from './uhr.js';
import { tagIn, tagPlus } from './zeit.js';

/**
 * E267 – Aufräumen: die App zählt, wie oft Leif Gebäude, Reiter und Seiten öffnet (gebündelt, nur Zähler je Tag in der
 * Tabelle nutzung, keine Inhalte), und Leif blendet Ungenutztes aus (dorf_stand 'ausgeblendet', Live). Ausgeblendet heißt
 * nur: nicht mehr in Listen, Seitenleiste, Reitern und Palette – Daten, Aktionen und Agenten bleiben unberührt.
 */
const SCHLUESSEL_RE = /^(?:gebaeude|reiter|seite):[^\n\r]{1,200}$/;
const AUFBEWAHREN_TAGE = 400;

const AusgeblendetSchema = z
  .object({
    gebaeude: z.array(z.string().min(1).max(100)).max(100).default([]),
    reiter: z.array(z.string().regex(/^[^/\n]{1,100}\/[a-z0-9-]{1,40}$/)).max(400).default([]),
  })
  .strict();

export function ausgeblendetLesen(db: DB): Ausgeblendet {
  const z2 = db.prepare("SELECT wert FROM dorf_stand WHERE schluessel = 'ausgeblendet'").get() as { wert: string } | undefined;
  const r = z2 ? AusgeblendetSchema.safeParse(JSON.parse(z2.wert)) : null;
  return r?.success ? r.data : { gebaeude: [], reiter: [] };
}

export function nutzungRouten(app: FastifyInstance, a: { db: DB; hub: LiveHub; uhr: Uhr }) {
  const plus = a.db.prepare('INSERT INTO nutzung (tag, schluessel, anzahl) VALUES (?, ?, ?) ON CONFLICT (tag, schluessel) DO UPDATE SET anzahl = anzahl + excluded.anzahl');
  app.post('/api/nutzung', async (req) => {
    const b = z
      .object({ zaehler: z.record(z.string().regex(SCHLUESSEL_RE), z.number().int().min(1).max(1000)).refine((r) => Object.keys(r).length <= 100, 'Höchstens 100 Einträge') })
      .strict()
      .parse(req.body);
    const tag = tagIn(a.uhr.jetzt());
    a.db.transaction(() => {
      for (const [k, n] of Object.entries(b.zaehler)) plus.run(tag, k, n);
      a.db.prepare('DELETE FROM nutzung WHERE tag < ?').run(tagPlus(tag, -AUFBEWAHREN_TAGE));
    })();
    return { ok: true };
  });
  app.get('/api/nutzung', async (req) => {
    const { tage } = z.object({ tage: z.coerce.number().int().min(1).max(AUFBEWAHREN_TAGE).default(90) }).parse(req.query);
    const heute = tagIn(a.uhr.jetzt());
    const ab = tagPlus(heute, -(tage - 1));
    const eintraege = a.db
      .prepare('SELECT schluessel, SUM(anzahl) AS anzahl, MAX(tag) AS zuletzt FROM nutzung WHERE tag >= ? GROUP BY schluessel ORDER BY anzahl DESC')
      .all(ab) as NutzungEintrag[];
    const seit = (a.db.prepare('SELECT MIN(tag) AS t FROM nutzung').get() as { t: string | null }).t;
    return { tage, ab, seit, eintraege };
  });
  app.get('/api/ausgeblendet', async () => ausgeblendetLesen(a.db));
  app.put('/api/ausgeblendet', async (req) => {
    const b = AusgeblendetSchema.parse(req.body);
    const neu = { gebaeude: [...new Set(b.gebaeude)], reiter: [...new Set(b.reiter)] };
    a.db.prepare("INSERT OR REPLACE INTO dorf_stand (schluessel, wert) VALUES ('ausgeblendet', ?)").run(JSON.stringify(neu));
    a.hub.senden({ typ: 'ausgeblendet.geaendert' });
    return neu;
  });
}
