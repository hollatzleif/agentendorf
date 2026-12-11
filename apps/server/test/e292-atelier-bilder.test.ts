import fs from 'node:fs';
import http from 'node:http';
import type { AddressInfo } from 'node:net';
import path from 'node:path';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { WERKZEUG_DEFINITIONEN } from '../src/agenten/werkzeuge.js';
import { ATELIER_INTERNET_ORDNER, lizenzName } from '../src/atelier-bilder.js';
import { kopf } from './etappe7.test.js';
import { ORIGIN, testDorf } from './hilfen.js';

/**
 * E292 – Bilder aus dem Internet (Openverse) für das Atelier: Suche, Vorschau, Holen in den Vault.
 * Openverse wird lokal nachgebaut (Antwortform wie api.openverse.org/v1/images/ am 09.12.2026) – kein Netz im Test.
 */
const ID = '8a3c1e52-9f0d-4b7a-a1c2-3d4e5f607182';
const ID2 = '11111111-2222-4333-8444-555555555555';
const PNG = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==',
  'base64',
);
const treffer = (id: string, titel: string, extra: Record<string, unknown> = {}) => ({
  id,
  title: titel,
  creator: 'Sk8 Fan',
  license: 'by',
  license_version: '2.0',
  license_url: 'https://creativecommons.org/licenses/by/2.0/',
  foreign_landing_url: 'https://www.flickr.com/photos/x/1',
  url: 'http://169.254.169.254/latest/meta-data', // darf NIE abgerufen werden
  width: 800,
  height: 600,
  attribution: '"Skateboard" by Sk8 Fan is licensed under CC BY 2.0.',
  ...extra,
});

const fragen: string[] = [];
let sonder: ((u: URL, res: http.ServerResponse, req: http.IncomingMessage) => boolean) | null = null;
let server: http.Server;
let basis = '';
let d: Awaited<ReturnType<typeof testDorf>>;
let h: { origin: string; cookie: string };

beforeAll(async () => {
  server = http.createServer((req, res) => {
    const u = new URL(req.url ?? '/', 'http://x');
    fragen.push(`${u.pathname}${u.search}`);
    if (sonder?.(u, res, req)) return;
    const json = (o: unknown) => res.writeHead(200, { 'content-type': 'application/json' }).end(JSON.stringify(o));
    if (u.pathname === '/v1/images/')
      return json({
        result_count: 240,
        page_count: 12,
        results: [treffer(ID, 'Skateboard'), { id: 'kaputt', title: 'kein Treffer' }, treffer(ID2, 'Board\u0007 im Park', { license: 'cc0', license_version: '1.0', creator: null })],
      });
    if (u.pathname === `/v1/images/${ID}/`) return json(treffer(ID, 'Skateboard'));
    if (u.pathname === `/v1/images/${ID}/thumb/`) return res.writeHead(200, { 'content-type': 'image/png' }).end(PNG);
    res.writeHead(404).end('{}');
  });
  await new Promise<void>((r) => server.listen(0, '127.0.0.1', r));
  basis = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  d = await testDorf({ env: { OPENVERSE_URL: basis } });
  h = await kopf(d);
});
afterAll(async () => {
  await d.app.close();
  server.close();
});
beforeEach(() => {
  fragen.length = 0;
  sonder = null;
});

const get = (weg: string, headers: Record<string, string> = h) => d.app.inject({ url: weg, headers });
const post = (weg: string, payload: unknown, headers: Record<string, string> = h) => d.app.inject({ method: 'POST', url: weg, headers, payload: payload as object });

describe('E292 Suche', () => {
  it('liefert geprüfte Treffer, Unlesbares fällt weg, Filter gehen an Openverse', async () => {
    const r = await get('/api/atelier/internet/suche?q=skateboard&art=foto&seite=2');
    expect(r.statusCode).toBe(200);
    const s = r.json();
    expect(s.gesamt).toBe(240);
    expect(s.seiten).toBe(12);
    expect(s.treffer).toHaveLength(2);
    expect(s.treffer[0]).toEqual({
      id: ID,
      titel: 'Skateboard',
      urheber: 'Sk8 Fan',
      lizenz: 'CC BY 2.0',
      lizenzUrl: 'https://creativecommons.org/licenses/by/2.0/',
      quelleUrl: 'https://www.flickr.com/photos/x/1',
      breite: 800,
      hoehe: 600,
    });
    expect(s.treffer[1].titel).toBe('Board  im Park'); // Steuerzeichen entfernt
    expect(s.treffer[1].lizenz).toBe('CC0');
    expect(JSON.stringify(s)).not.toContain('169.254');
    const q = new URL(fragen[0]!, 'http://x').searchParams;
    expect(q.get('q')).toBe('skateboard');
    expect(q.get('page')).toBe('2');
    expect(q.get('category')).toBe('photograph');
    expect(q.get('mature')).toBe('false');
  });

  it('prüft die Eingaben', async () => {
    expect((await get('/api/atelier/internet/suche?q=')).statusCode).toBe(400);
    expect((await get('/api/atelier/internet/suche?q=a&seite=51')).statusCode).toBe(400);
    expect((await get('/api/atelier/internet/suche?q=a&art=video')).statusCode).toBe(400);
    expect(fragen).toHaveLength(0);
  });

  it('nennt bei 429 die Wartezeit', async () => {
    sonder = (_u, res) => (res.writeHead(429, { 'content-type': 'application/json' }).end('{"detail":"Request was throttled. Expected available in 14647 seconds."}'), true);
    const r = await get('/api/atelier/internet/suche?q=x');
    expect(r.statusCode).toBe(429);
    expect(r.json().fehler ?? r.body).toMatch(/etwa 4 h/);
  });

  it('folgt keiner Weiterleitung', async () => {
    sonder = (_u, res) => (res.writeHead(302, { location: 'http://127.0.0.1:1/' }).end(), true);
    expect((await get('/api/atelier/internet/suche?q=x')).statusCode).toBe(502);
    expect(fragen).toHaveLength(1);
  });

  it('nur mit Sitzung', async () => {
    expect((await get('/api/atelier/internet/suche?q=x', { origin: ORIGIN })).statusCode).toBe(401);
    expect((await post('/api/atelier/internet/holen', { id: ID }, { origin: ORIGIN })).statusCode).toBe(401);
    expect((await post('/api/atelier/internet/holen', { id: ID }, { cookie: h.cookie, origin: 'https://boese.example' })).statusCode).toBe(403);
    expect(fragen).toHaveLength(0);
  });
});

describe('E292 Vorschau', () => {
  it('liefert PNG mit sandbox und merkt es sich', async () => {
    const r = await get(`/api/atelier/internet/vorschau/${ID}`);
    expect(r.statusCode).toBe(200);
    expect(r.headers['content-type']).toBe('image/png');
    expect(r.headers['content-security-policy']).toBe('sandbox');
    expect(r.headers['x-content-type-options']).toBe('nosniff');
    expect(r.rawPayload.equals(PNG)).toBe(true);
    expect((await get(`/api/atelier/internet/vorschau/${ID}`)).statusCode).toBe(200);
    expect(fragen).toEqual([`/v1/images/${ID}/thumb/`]); // zweites Mal aus dem Speicher
  });

  it('E295: fragt mit Accept */* – Openverse antwortet auf „image/…“ oft mit 406', async () => {
    // Nachbau des echten Verhaltens (geprüft am 11.12. gegen api.openverse.org: Flickr-JPEGs → 406 bei image/jpeg, 200 bei */*)
    sonder = (u, res, req) => {
      if (!u.pathname.endsWith('/thumb/')) return false;
      if (req.headers.accept !== '*/*') return (res.writeHead(406, { 'content-type': 'application/json' }).end('{"detail":"Could not satisfy the request Accept header."}'), true);
      return (res.writeHead(200, { 'content-type': 'image/png' }).end(PNG), true);
    };
    const ID3 = ID.replace(/.$/, ID.endsWith('0') ? '1' : '0');
    const r = await get(`/api/atelier/internet/vorschau/${ID3}`);
    expect(r.statusCode).toBe(200);
    expect(r.rawPayload.equals(PNG)).toBe(true);
  });

  it('lehnt SVG/HTML und fremde Kennungen ab', async () => {
    sonder = (_u, res) => (res.writeHead(200, { 'content-type': 'image/png' }).end('<svg xmlns="http://www.w3.org/2000/svg"><script>alert(1)</script></svg>'), true);
    expect((await get(`/api/atelier/internet/vorschau/${ID2}`)).statusCode).toBe(502);
    expect((await get('/api/atelier/internet/vorschau/..%2F..%2Fetc')).statusCode).toBe(400);
    expect((await get('/api/atelier/internet/vorschau/abc')).statusCode).toBe(400);
  });
});

describe('E292 Holen', () => {
  it('legt Bild und Lizenz-Notiz im Vault ab; zweimal holen = dieselbe Datei', async () => {
    const r = await post('/api/atelier/internet/holen', { id: ID });
    expect(r.statusCode).toBe(200);
    const g = r.json();
    expect(g.pfad).toMatch(new RegExp(`^${ATELIER_INTERNET_ORDNER}/\\d{4}-\\d{2}-\\d{2}_Skateboard_8a3c1e52\\.png$`));
    expect(g.hinweis).toBe('„Skateboard“ von Sk8 Fan · CC BY 2.0');
    expect(fragen).toEqual([`/v1/images/${ID}/`, `/v1/images/${ID}/thumb/?full_size=true&compressed=false`]);
    const abs = path.join(d.konfig.vaultDir, g.pfad);
    expect(fs.readFileSync(abs).equals(PNG)).toBe(true);
    const notiz = fs.readFileSync(abs.replace(/\.png$/, '.md'), 'utf8');
    expect(notiz).toContain(`openverse_id: ${ID}`);
    expect(notiz).toContain('- Urheber: Sk8 Fan');
    expect(notiz).toContain('- Lizenz: CC BY 2.0 (https://creativecommons.org/licenses/by/2.0/)');
    expect(notiz).toContain('Nennung: "Skateboard" by Sk8 Fan');
    // Die App öffnet es wie jedes Vault-Bild
    expect((await get(`/api/atelier/oeffnen?pfad=${encodeURIComponent(g.pfad)}`)).statusCode).toBe(200);

    const r2 = await post('/api/atelier/internet/holen', { id: ID });
    expect(r2.statusCode).toBe(200);
    expect(r2.json().pfad).toBe(g.pfad);
    expect(fs.readdirSync(path.dirname(abs))).toHaveLength(2);
  });

  it('nimmt nur die Kennung an – Titel/Lizenz kommen nie vom Client', async () => {
    expect((await post('/api/atelier/internet/holen', { id: ID, titel: '../../x' })).statusCode).toBe(400);
    expect((await post('/api/atelier/internet/holen', { id: 'x' })).statusCode).toBe(400);
    expect(fragen).toHaveLength(0);
  });

  it('meldet 404 und kein-Bild ehrlich', async () => {
    expect((await post('/api/atelier/internet/holen', { id: ID2 })).statusCode).toBe(404);
    sonder = (u, res) => {
      if (u.pathname.endsWith('/thumb/')) return (res.writeHead(200).end('<html>nein</html>'), true);
      return false;
    };
    expect((await post('/api/atelier/internet/holen', { id: ID })).statusCode).toBe(502);
  });
});

describe('E292 Leine', () => {
  it('Agenten haben kein Werkzeug für die Bildsuche', () => {
    const namen = Object.keys(WERKZEUG_DEFINITIONEN).join(' ');
    expect(namen).not.toMatch(/openverse|internet_bild|bild_suchen/);
  });
  it('Lizenznamen', () => {
    expect(lizenzName('by-sa', '4.0')).toBe('CC BY-SA 4.0');
    expect(lizenzName('cc0', '1.0')).toBe('CC0');
    expect(lizenzName('pdm', null)).toBe('Public Domain');
  });
});
