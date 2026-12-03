import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import { MAX_VORLAGEN, vorlagenVorschlaege, type AuftragsVorlage } from '@dorf/shared';
import type { DB } from './db.js';
import type { LiveHub } from './live.js';
import type { Schreibtisch } from './schreibtisch.js';

/**
 * E266 – Auftrags-Vorlagen: Leifs Vorlagen mit Platzhaltern in dorf_stand 'vorlagen' (Live für alle Geräte). Vorschläge
 * macht der Code ohne KI aus Leifs eigenen Aufträgen am Schreibtisch (App/Telegram, nichts Fremdes): ≥ 3× derselbe Anfang.
 */
const SCHLUESSEL = 'vorlagen';
const VorlageSchema = z
  .object({
    id: z.string().regex(/^[a-z0-9-]{1,40}$/),
    titel: z.string().trim().min(1).max(80),
    text: z.string().trim().min(1).max(4000),
  })
  .strict();
export const VorlagenSchema = z
  .array(VorlageSchema)
  .max(MAX_VORLAGEN)
  .refine((l) => new Set(l.map((v) => v.id)).size === l.length, 'Kennungen doppelt');

export function vorlagenLesen(db: DB): AuftragsVorlage[] {
  const z2 = db.prepare('SELECT wert FROM dorf_stand WHERE schluessel = ?').get(SCHLUESSEL) as { wert: string } | undefined;
  if (!z2) return [];
  const r = VorlagenSchema.safeParse(JSON.parse(z2.wert));
  return r.success ? r.data : [];
}

export function vorlagenRouten(app: FastifyInstance, a: { db: DB; hub: LiveHub; schreibtisch?: Schreibtisch }) {
  app.get('/api/vorlagen', async () => vorlagenLesen(a.db));
  app.put('/api/vorlagen', { bodyLimit: 512 * 1024 }, async (req) => {
    const b = VorlagenSchema.parse(req.body);
    a.db.prepare('INSERT OR REPLACE INTO dorf_stand (schluessel, wert) VALUES (?, ?)').run(SCHLUESSEL, JSON.stringify(b));
    a.hub.senden({ typ: 'vorlagen.geaendert' });
    return b;
  });
  app.get('/api/vorlagen/vorschlaege', async () => {
    if (!a.schreibtisch) return [];
    const texte: string[] = [];
    for (const t of a.schreibtisch.liste()) {
      if (t.quelle !== 'app' && t.quelle !== 'telegram') continue;
      try {
        const i = await a.schreibtisch.inhalt(t.id);
        if (i.fremd) continue;
        const text = i.text.replace(/!?\[\[[^\]]*\]\]/g, '').trim();
        if (text) texte.push(text);
      } catch {
        // Notiz gelöscht/verschoben – überspringen
      }
    }
    return vorlagenVorschlaege(texte, vorlagenLesen(a.db).map((v) => v.text));
  });
}
