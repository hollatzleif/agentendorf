import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import { APP_KATALOG, APP_NAME } from '@dorf/shared';
import type { AppDienst } from './dienst.js';

/** Rückleitung vom Anbieter (OAuth) – ohne Sitzung erreichbar (SameSite=Strict schickt das Cookie hier nicht mit), geprüft über state */
export const APPS_RUECKLEITUNG = '/api/apps/rueckleitung';

/** E262: Einstellungen → Apps. Antworten enthalten nie Tokens. */
export function appsRouten(app: FastifyInstance, apps: AppDienst) {
  const Name = z.object({ name: z.string().regex(APP_NAME) });
  app.get('/api/apps', async (req) => apps.infos(z.object({ werkzeuge: z.coerce.boolean().default(false) }).parse(req.query).werkzeuge));
  app.get('/api/apps/katalog', async () => APP_KATALOG);
  app.get('/api/apps/taten', async (req) => {
    const q = z.object({ tage: z.coerce.number().int().min(1).max(90).default(14) }).parse(req.query);
    return apps.taten({ seit: Date.now() - q.tage * 86_400_000 });
  });
  app.post('/api/apps', async (req) => {
    const b = z
      .object({
        name: z.string().regex(APP_NAME),
        titel: z.string().min(1).max(60),
        symbol: z.string().max(8).default('🔌'),
        url: z.string().min(8).max(500),
        anmeldung: z.enum(['oauth', 'token', 'keine']),
        token: z.string().max(4000).optional(),
      })
      .parse(req.body);
    apps.anlegen(b);
    return (await apps.infos()).find((a) => a.name === b.name);
  });
  app.patch('/api/apps/:name', async (req) => {
    const { name } = Name.parse(req.params);
    const b = z
      .object({
        titel: z.string().min(1).max(60).optional(),
        symbol: z.string().min(1).max(8).optional(),
        url: z.string().min(8).max(500).optional(),
        an: z.boolean().optional(),
        buergermeister: z.boolean().optional(),
        schreiben: z.enum(['direkt', 'freigabe', 'nie']).optional(),
        leseHinweiseVertrauen: z.boolean().optional(),
        aus: z.array(z.string().max(200)).max(200).optional(),
      })
      .parse(req.body);
    apps.aendern(name, b);
    return (await apps.infos()).find((a) => a.name === name);
  });
  app.delete('/api/apps/:name', async (req) => {
    apps.entfernen(Name.parse(req.params).name);
    return { ok: true };
  });
  app.put('/api/apps/:name/token', async (req) => {
    const { name } = Name.parse(req.params);
    apps.tokenSetzen(name, z.object({ token: z.string().min(1).max(4000) }).parse(req.body).token);
    return { ok: true };
  });
  app.post('/api/apps/:name/abmelden', async (req) => {
    apps.abmelden(Name.parse(req.params).name);
    return { ok: true };
  });
  app.post('/api/apps/:name/anmelden', async (req) => apps.anmelden(Name.parse(req.params).name));
  /** Verbindung prüfen: Werkzeugliste frisch holen */
  app.post('/api/apps/:name/pruefen', async (req) => {
    const { name } = Name.parse(req.params);
    try {
      const r = await apps.werkzeuge(name, true);
      return { ok: true, werkzeuge: r.werkzeuge.length, verworfen: r.verworfen };
    } catch (e) {
      return { ok: false, fehler: (e as Error).message.slice(0, 400) };
    }
  });
  app.get(APPS_RUECKLEITUNG, async (req, reply) => {
    const q = z
      .object({ code: z.string().min(1).max(4000).optional(), state: z.string().min(1).max(200).optional(), error: z.string().max(200).optional() })
      .catch({})
      .parse(req.query);
    let ziel = '/einstellungen?bereich=apps&apps=ok#apps';
    let text = 'Verbunden.';
    try {
      if (!q.code || !q.state) throw new Error(q.error ? `Der Anbieter meldet: ${q.error}` : 'Kein Code zurückgekommen.');
      const a = await apps.rueckleitungVerarbeiten(q.code, q.state);
      text = `${a.titel} ist verbunden.`;
    } catch (e) {
      req.log.warn(`App-Anmeldung: ${(e as Error).message}`);
      ziel = '/einstellungen?bereich=apps&apps=fehler#apps';
      text = 'Die Anmeldung hat nicht geklappt.';
    }
    // wie E219 (Saxo): eine kleine Seite statt Weiterleitung – sonst fehlt das Dorf-Cookie (SameSite=Strict)
    return reply
      .type('text/html; charset=utf-8')
      .header('Cache-Control', 'no-store')
      .send(
        `<!doctype html><html lang="de"><head><meta charset="utf-8"><meta http-equiv="refresh" content="0;url=${ziel}"><title>Apps</title></head>` +
          `<body><p>${text.replace(/[<>&"]/g, '')} <a href="${ziel}">Weiter</a></p></body></html>`,
      );
  });
}
