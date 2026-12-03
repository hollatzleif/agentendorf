import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import { WOCHENREVIEW_SCHRITTE, type WochenreviewStand } from '@dorf/shared';
import type { DB } from './db.js';
import type { LiveHub } from './live.js';
import type { Uhr } from './uhr.js';
import { tagIn, tagPlus } from './zeit.js';

/**
 * E267 – geführte Wochenreview (/wochenreview, dieselben Schritte wie /planen): welche Schritte für welche Woche erledigt
 * sind, steht jetzt auf dem Server (vorher nur im Gerät) – so sieht jedes Gerät denselben Stand, und „Wartet auf dich“
 * erinnert sonntags/montags, solange die Review offen ist. Woche = Montag als JJJJ-MM-TT; sonntags zählt die kommende.
 */
const SCHLUESSEL = 'wochenreview';
const Stand = z.object({ woche: z.string(), schritte: z.array(z.enum(WOCHENREVIEW_SCHRITTE)), fertig: z.number().optional() });

export function planungsWoche(jetzt: number): string {
  const tag = tagIn(jetzt);
  const wt = new Date(`${tag}T12:00:00Z`).getUTCDay();
  return wt === 0 ? tagPlus(tag, 1) : tagPlus(tag, -((wt + 6) % 7));
}

export function wochenreviewLesen(db: DB, uhr: Uhr): WochenreviewStand {
  const woche = planungsWoche(uhr.jetzt());
  const z2 = db.prepare('SELECT wert FROM dorf_stand WHERE schluessel = ?').get(SCHLUESSEL) as { wert: string } | undefined;
  const r = z2 ? Stand.safeParse(JSON.parse(z2.wert)) : null;
  if (!r?.success || r.data.woche !== woche) return { woche, schritte: [] };
  return r.data;
}

/** offen = sonntags oder montags und die Review dieser Planungswoche ist nicht abgeschlossen */
export function wochenreviewOffen(db: DB, uhr: Uhr): string | null {
  const wt = new Date(`${tagIn(uhr.jetzt())}T12:00:00Z`).getUTCDay();
  if (wt !== 0 && wt !== 1) return null;
  const s = wochenreviewLesen(db, uhr);
  return s.fertig ? null : s.woche;
}

export function wochenreviewRouten(app: FastifyInstance, a: { db: DB; hub: LiveHub; uhr: Uhr }) {
  app.get('/api/wochenreview', async () => wochenreviewLesen(a.db, a.uhr));
  app.put('/api/wochenreview', async (req) => {
    const b = z.object({ schritte: z.array(z.enum(WOCHENREVIEW_SCHRITTE)).max(WOCHENREVIEW_SCHRITTE.length), fertig: z.boolean().optional() }).strict().parse(req.body);
    const alt = wochenreviewLesen(a.db, a.uhr);
    const neu: WochenreviewStand = {
      woche: alt.woche,
      schritte: WOCHENREVIEW_SCHRITTE.filter((s) => b.schritte.includes(s)),
      ...(b.fertig === true ? { fertig: alt.fertig ?? a.uhr.jetzt() } : b.fertig === false ? {} : alt.fertig ? { fertig: alt.fertig } : {}),
    };
    a.db.prepare('INSERT OR REPLACE INTO dorf_stand (schluessel, wert) VALUES (?, ?)').run(SCHLUESSEL, JSON.stringify(neu));
    a.hub.senden({ typ: 'wochenreview.geaendert' });
    return neu;
  });
}
