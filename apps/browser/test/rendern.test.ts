import http from 'node:http';
import type { AddressInfo } from 'node:net';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { Renderer } from '../src/rendern.js';
import { runnerStarten } from '../src/runner.js';

const executablePath = process.env.PW_CHROMIUM ?? (process.env.CI ? undefined : '/opt/pw-browsers/chromium');
const GEHEIM = 'r'.repeat(40);

/** Testseite: Daten eingebettet (wie die Turnierseite) + per fetch nachgeladen + Formular */
let posts = 0;
const seite = http.createServer((req, res) => {
  if (req.method === 'POST') {
    posts++;
    res.writeHead(200);
    return res.end('ok');
  }
  if (req.url === '/daten.json') {
    res.writeHead(200, { 'content-type': 'application/json' });
    return res.end(JSON.stringify({ bots: [{ name: 'Nachgeladen', gewinn: 5 }] }));
  }
  res.writeHead(200, { 'content-type': 'text/html; charset=utf-8' });
  res.end(`<!doctype html><html><head><title>Arena</title></head><body>
<script id="arena-data" type="application/json">{"bots":[{"name":"Bullseye Bank","pnl":114.06}]}</script>
<div id="ziel"></div><button id="mehr">mehr laden</button>
<form method="post" action="/senden"><input name="x"><button id="senden" type="submit">Senden</button></form>
<script>
fetch('/daten.json').then(r=>r.json()).then(d=>{document.getElementById('ziel').textContent='Geladen: '+d.bots[0].name});
document.getElementById('mehr').onclick=()=>{const p=document.createElement('p');p.textContent='Mehr Bots da';document.body.appendChild(p)};
</script></body></html>`);
});
let basis = '';

beforeAll(async () => {
  await new Promise<void>((r) => seite.listen(0, '127.0.0.1', r));
  basis = `http://127.0.0.1:${(seite.address() as AddressInfo).port}`;
});
afterAll(() => seite.close());

describe('E275: Renderer', () => {
  it('rendert JS, zeigt fetch-Antworten und eingebettetes JSON, klickt, holt Inhalte ab; Formular wird nie abgesendet', async () => {
    const r = new Renderer({ executablePath, lokalErlaubt: true });
    try {
      const e = await r.rendern({ url: `${basis}/`, warten_auf: '#ziel:has-text("Geladen")', klicken: ['#mehr', '#senden'] });
      expect(e.text).toContain('Geladen: Nachgeladen');
      expect(e.text).toContain('Mehr Bots da');
      expect(e.antworten.some((a) => a.url.endsWith('/daten.json') && a.typ.includes('json'))).toBe(true);
      expect(e.eingebettet).toEqual([{ schluessel: 'e1', id: 'arena-data', typ: 'application/json', groesse: expect.any(Number) }]);
      expect(e.hinweise.join(' ')).toMatch(/Formular absenden ist nicht erlaubt/);
      expect(posts).toBe(0);
      const ein = r.inhalt(e.abholung, 'e1');
      expect(JSON.parse(ein.daten.toString()).bots[0].name).toBe('Bullseye Bank');
      const a = e.antworten.find((x) => x.url.endsWith('/daten.json'))!;
      expect(JSON.parse(r.inhalt(e.abholung, a.schluessel).daten.toString()).bots[0].name).toBe('Nachgeladen');
    } finally {
      await r.beenden();
    }
  });

  it('ohne Ausnahme: lokale Adresse gesperrt; Runner im Render-Modus kennt nur /rendern', async () => {
    const r = new Renderer({ executablePath });
    const server = runnerStarten({ port: 0, host: '127.0.0.1', geheimnis: GEHEIM, renderer: r });
    await new Promise((res) => server.once('listening', res));
    const port = (server.address() as AddressInfo).port;
    const post = async (weg: string, daten: unknown) =>
      (await (await fetch(`http://127.0.0.1:${port}${weg}`, { method: 'POST', headers: { authorization: `Bearer ${GEHEIM}` }, body: JSON.stringify(daten) })).json()) as { ok: boolean; fehler?: string };
    try {
      expect(await post('/rendern', { url: `${basis}/` })).toMatchObject({ ok: false, fehler: expect.stringMatching(/gesperrt/) });
      expect(await post('/rendern', { url: 'http://dorf:3000/' })).toMatchObject({ ok: false });
      expect(await post('/oeffnen', { url: '/' })).toMatchObject({ ok: false, fehler: 'Unbekannt.' });
    } finally {
      server.close();
      await r.beenden();
    }
  });
});
