import http from 'node:http';
import type { AddressInfo } from 'node:net';
import { expect, test, type Page } from '@playwright/test';

/**
 * E262: Einstellungen → Apps – eigene MCP-Adresse mit Token anschließen, Verbindung prüfen, Werkzeug abschalten, Rathaus-Reiter.
 * Der MCP-Server ist ein kleiner Nachbau (Streamable HTTP mit JSON-Antworten, nur initialize + tools/list).
 */
const ORIGIN = `http://127.0.0.1:${process.env.E2E_PORT ?? 3999}`;
const TOKEN = 'e2e-geheim-token';

function mcpNachbau(): Promise<{ url: string; zu: () => void }> {
  const server = http.createServer((req, res) => {
    if (req.method !== 'POST') {
      res.writeHead(405).end();
      return;
    }
    if (req.headers.authorization !== `Bearer ${TOKEN}`) {
      res.writeHead(401, { 'content-type': 'application/json' }).end('{"error":"invalid_token"}');
      return;
    }
    let text = '';
    req.on('data', (d) => (text += d));
    req.on('end', () => {
      const m = JSON.parse(text) as { id?: number | string; method: string; params?: { protocolVersion?: string } };
      if (m.id === undefined) {
        res.writeHead(202).end();
        return;
      }
      const antwort = (result: unknown) => res.writeHead(200, { 'content-type': 'application/json' }).end(JSON.stringify({ jsonrpc: '2.0', id: m.id, result }));
      if (m.method === 'initialize')
        return antwort({ protocolVersion: m.params?.protocolVersion, capabilities: { tools: {} }, serverInfo: { name: 'nachbau', version: '1.0.0' } });
      if (m.method === 'tools/list')
        return antwort({
          tools: [
            { name: 'suchen', description: 'Sucht Seiten', inputSchema: { type: 'object', properties: { q: { type: 'string' } } }, annotations: { readOnlyHint: true } },
            { name: 'anlegen', description: 'Legt eine Seite an', inputSchema: { type: 'object', properties: { titel: { type: 'string' } } } },
          ],
        });
      res.writeHead(200, { 'content-type': 'application/json' }).end(JSON.stringify({ jsonrpc: '2.0', id: m.id, error: { code: -32601, message: 'unbekannt' } }));
    });
  });
  return new Promise((ok) =>
    server.listen(0, '127.0.0.1', () => ok({ url: `http://127.0.0.1:${(server.address() as AddressInfo).port}/mcp`, zu: () => server.close() })),
  );
}

async function anmelden(page: Page) {
  await page.addInitScript(() => localStorage.setItem('dorf-ansicht', 'liste'));
  await page.goto('/');
  await page.getByLabel('Passwort').fill('e2e-Passwort-sehr-lang-1');
  await page.getByRole('button', { name: 'Ins Dorf' }).click();
  await expect(page.getByRole('heading', { name: 'Dorfplatz' })).toBeVisible();
}

test('E262: App mit Token anschließen, prüfen, Werkzeug abschalten, Rathaus-Reiter', async ({ page }, info) => {
  test.setTimeout(60_000);
  const mcp = await mcpNachbau();
  const name = `e2e${info.project.name.slice(0, 3)}${Date.now().toString(36).slice(-5)}`;
  try {
    await anmelden(page);
    await page.goto('/einstellungen#apps');
    const apps = page.getByTestId('apps');
    await expect(apps.getByText('kein Rückgängig')).toBeVisible();
    await apps.getByRole('button', { name: '+ App anschließen' }).click();
    const neu = page.getByTestId('app-neu');
    // Katalog mit den geprüften Vorlagen
    for (const t of ['Notion', 'Todoist', 'GitHub', 'Zapier']) await expect(neu.getByRole('button', { name: new RegExp(t) })).toBeVisible();
    await neu.getByRole('button', { name: 'Eigene Adresse …' }).click();
    await neu.getByLabel('Kurzname').fill(name);
    await neu.getByLabel('Titel').fill('Nachbau');
    await neu.getByLabel('MCP-Adresse').fill(mcp.url);
    await neu.getByLabel('Anmeldung').selectOption('token');
    await neu.getByPlaceholder('wird nur auf dem Server gespeichert').fill(TOKEN);
    await neu.getByRole('button', { name: 'Anschließen', exact: true }).click();

    const zeile = page.getByTestId(`app-${name}`);
    await expect(zeile).toContainText('verbunden');
    await zeile.getByRole('button', { name: /Nachbau/ }).click();
    await zeile.getByRole('button', { name: 'Verbindung prüfen' }).click();
    await expect(zeile.getByRole('status')).toContainText('Verbunden – 2 Werkzeuge');
    // der Token kommt nie zurück
    expect(JSON.stringify(await (await page.request.get('/api/apps?werkzeuge=1')).json())).not.toContain(TOKEN);

    const werkzeuge = zeile.locator('.app-werkzeuge');
    await werkzeuge.locator('summary').click();
    await expect(werkzeuge.locator('summary')).toHaveText('Werkzeuge (2 von 2 an)');
    await expect(werkzeuge.locator('li', { hasText: 'suchen' })).toContainText('liest');
    await expect(werkzeuge.locator('li', { hasText: 'anlegen' })).toContainText('schreibt');
    // die Anzeige folgt einen Takt später (TanStack bündelt) – darum click + Erwartung statt uncheck()
    const anlegen = werkzeuge.locator('li', { hasText: 'anlegen' }).getByRole('checkbox');
    await anlegen.click();
    await expect(anlegen).not.toBeChecked();
    await expect(werkzeuge.locator('summary')).toHaveText('Werkzeuge (1 von 2 an)');

    // Notschalter
    const an = zeile.getByRole('checkbox', { name: 'Nachbau an' });
    await an.click();
    await expect(an).not.toBeChecked();
    await expect(zeile).toContainText('ausgeschaltet');

    await page.goto('/gebaeude/Rathaus?reiter=apps');
    await expect(page.getByTestId('app-taten')).toContainText('Rückgängig geht hier nicht');
  } finally {
    await page.request.delete(`/api/apps/${name}`, { headers: { origin: ORIGIN } });
    mcp.zu();
  }
});
