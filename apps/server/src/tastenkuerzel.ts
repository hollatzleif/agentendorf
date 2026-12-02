import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import { kuerzelPruefen, MAX_BELEGUNG, MAX_KUERZEL_JE_BEFEHL, type Tastenbelegung } from '@dorf/shared';
import type { DB } from './db.js';
import type { LiveHub } from './live.js';

/**
 * E261 – Tastenkürzel: Leifs Belegung (nur Abweichungen vom Standard) in dorf_stand 'tastenkuerzel', für alle Geräte;
 * „nur dieses Gerät“ hält die App selbst (localStorage). Befehls-IDs sind frei (Seiten, Gebäude-Reiter, Aktionen …),
 * geprüft werden Form und Größe.
 */
const SCHLUESSEL = 'tastenkuerzel';
const Kuerzel = z.string().superRefine((k, ctx) => {
  const f = kuerzelPruefen(k);
  if (f) ctx.addIssue({ code: 'custom', message: `${k}: ${f}` });
});
export const BelegungSchema = z
  .record(z.string().min(1).max(300), z.array(Kuerzel).max(MAX_KUERZEL_JE_BEFEHL))
  .refine((b) => Object.keys(b).length <= MAX_BELEGUNG, `Höchstens ${MAX_BELEGUNG} Einträge`);

export function belegungLesen(db: DB): Tastenbelegung {
  const z2 = db.prepare('SELECT wert FROM dorf_stand WHERE schluessel = ?').get(SCHLUESSEL) as { wert: string } | undefined;
  if (!z2) return {};
  const r = BelegungSchema.safeParse(JSON.parse(z2.wert));
  return r.success ? r.data : {};
}

export function tastenkuerzelRouten(app: FastifyInstance, a: { db: DB; hub: LiveHub }) {
  app.get('/api/tastenkuerzel', async () => belegungLesen(a.db));
  app.put('/api/tastenkuerzel', { bodyLimit: 512 * 1024 }, async (req) => {
    const b = BelegungSchema.parse(req.body);
    a.db.prepare('INSERT OR REPLACE INTO dorf_stand (schluessel, wert) VALUES (?, ?)').run(SCHLUESSEL, JSON.stringify(b));
    a.hub.senden({ typ: 'tastenkuerzel.geaendert' });
    return b;
  });
}
