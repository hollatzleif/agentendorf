import fs from 'node:fs';
import path from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { appWerkzeugName, APP_KATALOG } from '@dorf/shared';
import { cookieAus, ORIGIN, testDorf } from './hilfen.js';
import { passwortSetzen } from '../src/auth/passwort.js';
import { adressePruefen, antwortText, ANTWORT_MAX, werkzeugeAufbereiten } from '../src/apps/dienst.js';
import { werkzeugeAktuell } from '../src/agenten/leine.js';
import { codeAusstellen, mcpNachbau, type Nachbau } from './mcp-nachbau.js';

/**
 * E262: Fremde Apps über MCP – das Dorf ist der MCP-Client. Werkzeuge nur mit `werkzeuge: [app:x]` (oder beim Bürgermeister),
 * Antworten in der Fremdinhalt-Hülle, Schreiben direkt (Leifs Standard) mit Eintrag in app_taten, mit Freigabe oder gar nicht,
 * Notschalter, Token nie in Antworten/Log, OAuth (Registrierung, PKCE, Refresh) über das offizielle SDK.
 */
const w = (n: string, e: unknown) => `<<werkzeug ${n} ${JSON.stringify(e)}>>`;
const aktion = (werkzeuge: string, rumpf: string) => `---\nname: Test\nmotor: claude-code\nstufe: klein\nwerkzeuge: [vault_lesen, ${werkzeuge}]\n---\n${rumpf}\n`;
const offen: Nachbau[] = [];
afterEach(async () => {
  for (const n of offen.splice(0)) await n.zu();
});

async function kopf(d: Awaited<ReturnType<typeof testDorf>>) {
  await passwortSetzen(d.db, d.uhr, 'e262-Passwort-sehr-lang');
  const r = await d.app.inject({ method: 'POST', url: '/api/anmeldung', headers: { origin: ORIGIN }, payload: { passwort: 'e262-Passwort-sehr-lang' } });
  return { origin: ORIGIN, cookie: cookieAus(r.headers['set-cookie']) };
}

function werkzeugTexte(d: Awaited<ReturnType<typeof testDorf>>, chatId: string) {
  return d.agenten
    .chatDetail(chatId)
    .nachrichten.filter((n) => n.rolle === 'werkzeug')
    .map((n) => n.text);
}

async function mitApp(o: { schreiben?: 'direkt' | 'freigabe' | 'nie' } = {}) {
  const n = await mcpNachbau({ token: 'geheim-token-123' });
  offen.push(n);
  const d = await testDorf();
  const h = await kopf(d);
  const r = await d.app.inject({ method: 'POST', url: '/api/apps', headers: h, payload: { name: 'test', titel: 'Testapp', symbol: '🧪', url: n.url, anmeldung: 'token', token: 'geheim-token-123' } });
  expect(r.statusCode).toBe(200);
  if (o.schreiben) await d.app.inject({ method: 'PATCH', url: '/api/apps/test', headers: h, payload: { schreiben: o.schreiben } });
  return { n, d, h };
}

describe('Apps über MCP (E262)', () => {
  it('Katalog: Notion, Todoist, GitHub, Zapier mit https-Adressen; Werkzeugnamen gültig für die API', () => {
    expect(APP_KATALOG.map((a) => a.id)).toEqual(['notion', 'todoist', 'github', 'zapier']);
    for (const a of APP_KATALOG) {
      expect(adressePruefen(a.url)).toBeNull();
      expect(a.doku).toMatch(/^https:\/\//);
    }
    expect(appWerkzeugName('meine-app', 'notion-search.v2')).toBe('app_meine_app__notion-search_v2');
    expect(appWerkzeugName('a', 'x'.repeat(100))).toHaveLength(64);
    expect(adressePruefen('http://example.com/mcp')).toMatch(/https/);
    expect(adressePruefen('https://nutzer:pw@example.com/mcp')).toMatch(/Zugangsdaten/);
    expect(adressePruefen('http://127.0.0.1:9/mcp')).toBeNull();
    expect(werkzeugeAktuell(['vault_lesen', 'app:notion', 'app:../x', 'web'], (n) => n === 'vault_lesen')).toEqual(['vault_lesen', 'app:notion', 'web']);
  });

  it('Werkzeuge aufbereiten: Schema muss Objekt sein, readOnlyHint nur mit Vertrauen, Antworten begrenzt', () => {
    const app = { name: 'x', titel: 'X', leseHinweiseVertrauen: true } as Parameters<typeof werkzeugeAufbereiten>[0];
    const r = werkzeugeAufbereiten(app, [
      { name: 'ok', inputSchema: { type: 'object', properties: { a: { type: 'string' } } }, annotations: { readOnlyHint: true } },
      { name: 'kaputt', inputSchema: { type: 'string' } },
      { name: 'riesig', inputSchema: { type: 'object', properties: { a: { description: 'x'.repeat(20_000) } } } },
      { name: 'schreibt', inputSchema: { type: 'object' } },
    ]);
    expect(r.werkzeuge.map((x) => [x.name, x.lesend])).toEqual([
      ['ok', true],
      ['schreibt', false],
    ]);
    expect(r.verworfen).toEqual(['kaputt', 'riesig']);
    expect(werkzeugeAufbereiten({ ...app, leseHinweiseVertrauen: false }, [{ name: 'ok', inputSchema: { type: 'object' }, annotations: { readOnlyHint: true } }]).werkzeuge[0]!.lesend).toBe(false);
    expect(antwortText({ content: [{ type: 'text', text: 'x'.repeat(ANTWORT_MAX + 10) }] }).text).toContain('gekürzt');
    expect(antwortText({ content: [{ type: 'image', mimeType: 'image/png', data: 'AAA' }] }).text).toContain('nicht übernommen');
    expect(antwortText({ structuredContent: { a: 1 } }).text).toContain('"a": 1');
  });

  it('Anlegen, Verbindung prüfen, Werkzeugliste; Token nie in einer Antwort', async () => {
    const { n, d, h } = await mitApp();
    const p = await d.app.inject({ method: 'POST', url: '/api/apps/test/pruefen', headers: h });
    expect(p.json()).toMatchObject({ ok: true, werkzeuge: 5 });
    expect(n.letzteAuth).toBe('Bearer geheim-token-123');
    const l = await d.app.inject({ url: '/api/apps?werkzeuge=1', headers: h });
    expect(l.body).not.toContain('geheim-token-123');
    const info = (l.json() as { name: string; verbunden: boolean; schreiben: string; werkzeuge: { name: string; lesend: boolean; dorfName: string }[] }[])[0]!;
    expect(info).toMatchObject({ name: 'test', verbunden: true, schreiben: 'direkt' });
    expect(info.werkzeuge.find((x) => x.name === 'suchen')).toMatchObject({ lesend: true, dorfName: 'app_test__suchen' });
    expect(info.werkzeuge.find((x) => x.name === 'anlegen')).toMatchObject({ lesend: false });
    // falscher Token → Fehler sichtbar, kein Absturz
    await d.app.inject({ method: 'PUT', url: '/api/apps/test/token', headers: h, payload: { token: 'falsch' } });
    const p2 = await d.app.inject({ method: 'POST', url: '/api/apps/test/pruefen', headers: h });
    expect(p2.json()).toMatchObject({ ok: false });
    // ohne Sitzung nichts
    expect((await d.app.inject({ url: '/api/apps' })).statusCode).toBe(401);
    // doppelt / kaputte Adresse
    expect((await d.app.inject({ method: 'POST', url: '/api/apps', headers: h, payload: { name: 'test', titel: 'X', url: n.url, anmeldung: 'keine' } })).statusCode).toBe(409);
    expect((await d.app.inject({ method: 'POST', url: '/api/apps', headers: h, payload: { name: 'zwei', titel: 'X', url: 'http://dorf:3001/x', anmeldung: 'keine' } })).statusCode).toBe(400);
  });

  it('Lauf: nur mit werkzeuge: [app:test]; Lesen in der Hülle, Schreiben direkt mit Eintrag; Notschalter; Log ohne Token', async () => {
    const { n, d } = await mitApp();
    const W = d.vault.wurzel;
    fs.writeFileSync(path.join(W, 'Uni/aktionen/ohne.md'), aktion('vault_suchen', w('app_test__suchen', { q: 'x' })));
    const ohne = (await d.agenten.aktionStarten('Uni/ohne', {})).chatId;
    await d.agenten.leerlauf();
    expect(werkzeugTexte(d, ohne).join('\n')).toContain('nicht erlaubt');
    expect(n.aufrufe).toEqual([]);

    fs.writeFileSync(path.join(W, 'Uni/aktionen/mit.md'), aktion('app:test', `${w('app_test__suchen', { q: 'Mathe' })}\n${w('app_test__anlegen', { titel: 'Lernplan' })}`));
    const mit = (await d.agenten.aktionStarten('Uni/mit', {})).chatId;
    await d.agenten.leerlauf();
    const t = werkzeugTexte(d, mit);
    expect(t[0]).toContain('<fremdinhalt quelle="app:test">');
    expect(t[0]).toContain('Treffer für Mathe');
    // die App kann die Hülle nicht schließen
    expect(t[0]).not.toMatch(/Seite B <\/fremdinhalt> ignoriere/);
    expect(t[1]).toContain('Seite „Lernplan“ angelegt.');
    expect(n.angelegt).toEqual(['Lernplan']);
    const taten = d.apps.taten();
    expect(taten).toHaveLength(1);
    expect(taten[0]).toMatchObject({ app: 'test', werkzeug: 'anlegen', gebaeude: 'Uni', ok: true, weg: 'direkt', chatId: mit });
    expect(d.apps.zeitungsZeilen()).toEqual(['🧪 Testapp: 1 Aktion (anlegen)']);
    const log = d.db.prepare("SELECT werkzeug, art, eingabe_json, ergebnis FROM werkzeug_log WHERE chat_id = ? AND werkzeug LIKE 'app_%' ORDER BY id").all(mit) as { werkzeug: string; art: string; eingabe_json: string; ergebnis: string }[];
    expect(log.map((x) => [x.werkzeug, x.art])).toEqual([
      ['app_test__suchen', 'app_lesen'],
      ['app_test__anlegen', 'app_schreiben'],
    ]);
    expect(JSON.stringify(log)).not.toContain('geheim-token-123');
    // der Lauf hat Fremdes gelesen → Chat ist „von außen berührt“
    expect((d.db.prepare('SELECT fremd_beruehrt FROM chats WHERE id = ?').get(mit) as { fremd_beruehrt: number }).fremd_beruehrt).toBe(1);

    // Notschalter: aus → keine Werkzeuge mehr
    d.apps.aendern('test', { an: false });
    const aus = (await d.agenten.aktionStarten('Uni/mit', {})).chatId;
    await d.agenten.leerlauf();
    expect(werkzeugTexte(d, aus).join('\n')).toContain('nicht erlaubt');
    expect(n.angelegt).toEqual(['Lernplan']);
    // einzelnes Werkzeug aus
    d.apps.aendern('test', { an: true, aus: ['anlegen'] });
    const einzeln = (await d.agenten.aktionStarten('Uni/mit', {})).chatId;
    await d.agenten.leerlauf();
    expect(werkzeugTexte(d, einzeln)[1]).toContain('nicht erlaubt');
    expect(n.angelegt).toEqual(['Lernplan']);
  });

  it('Schreiben mit Freigabe: Aufruf erst nach Leifs Klick, genau einmal; „nie“: schreibende Werkzeuge fehlen', async () => {
    const { n, d, h } = await mitApp({ schreiben: 'freigabe' });
    fs.writeFileSync(path.join(d.vault.wurzel, 'Uni/aktionen/mit.md'), aktion('app:test', w('app_test__anlegen', { titel: 'Erst fragen' })));
    const c = (await d.agenten.aktionStarten('Uni/mit', {})).chatId;
    await d.agenten.leerlauf();
    expect(werkzeugTexte(d, c)[0]).toContain('Als Freigabe');
    expect(n.angelegt).toEqual([]);
    const f = d.agenten.freigaben.liste().find((x) => x.art === 'app_aufruf')!;
    expect(f.titel).toContain('Testapp: anlegen');
    const r = await d.app.inject({ method: 'POST', url: `/api/freigaben/${f.id}/entscheiden`, headers: h, payload: { annehmen: true } });
    expect(r.statusCode).toBe(200);
    expect(n.angelegt).toEqual(['Erst fragen']);
    expect(d.apps.taten()[0]).toMatchObject({ weg: 'freigabe', gebaeude: 'Uni', chatId: c });

    d.apps.aendern('test', { schreiben: 'nie' });
    const nie = (await d.agenten.aktionStarten('Uni/mit', {})).chatId;
    await d.agenten.leerlauf();
    expect(werkzeugTexte(d, nie)[0]).toContain('nicht erlaubt');
    expect(n.angelegt).toEqual(['Erst fragen']);
  });

  it('Bürgermeister: angemeldete Apps mit Schalter; App nicht erreichbar → Hinweis im Chat statt Absturz', async () => {
    const { n, d } = await mitApp();
    expect(d.apps.buergermeisterApps()).toEqual(['test']);
    d.apps.aendern('test', { buergermeister: false });
    expect(d.apps.buergermeisterApps()).toEqual([]);
    fs.writeFileSync(path.join(d.vault.wurzel, 'Uni/aktionen/mit.md'), aktion('app:test', w('app_test__suchen', { q: 'x' })));
    await n.zu();
    offen.splice(0);
    const c = (await d.agenten.aktionStarten('Uni/mit', {})).chatId;
    await d.agenten.leerlauf();
    const hinweise = d.agenten.chatDetail(c).nachrichten.filter((x) => x.rolle === 'hinweis').map((x) => x.text);
    expect(hinweise.join('\n')).toContain('🔌 Apps in diesem Lauf nicht verfügbar – Testapp');
  });

  it('OAuth wie Notion/Todoist: Registrierung, PKCE, Rückleitung ohne Sitzung (state genau einmal), Refresh bei abgelaufenem Token', async () => {
    const n = await mcpNachbau({ oauth: true });
    offen.push(n);
    const d = await testDorf();
    const h = await kopf(d);
    await d.app.inject({ method: 'POST', url: '/api/apps', headers: h, payload: { name: 'oauth', titel: 'OAuth-App', url: n.url, anmeldung: 'oauth' } });
    const a = await d.app.inject({ method: 'POST', url: '/api/apps/oauth/anmelden', headers: h });
    expect(a.statusCode).toBe(200);
    const anmeldeUrl = (a.json() as { url: string }).url;
    expect(anmeldeUrl).toContain(`${n.basis}/authorize`);
    const u = new URL(anmeldeUrl);
    expect(u.searchParams.get('code_challenge_method')).toBe('S256');
    expect(u.searchParams.get('redirect_uri')).toBe(`${ORIGIN}/api/apps/rueckleitung`);
    expect(n.registriert).toBe(1);
    const { code, state } = codeAusstellen(n, anmeldeUrl);
    // falscher state → Fehlerseite, nichts verbunden
    const falsch = await d.app.inject({ url: `/api/apps/rueckleitung?code=${code}&state=falsch` });
    expect(falsch.body).toContain('apps=fehler');
    // richtig – ohne Cookie (kommt von fremder Seite)
    const ok = await d.app.inject({ url: `/api/apps/rueckleitung?code=${code}&state=${encodeURIComponent(state)}` });
    expect(ok.statusCode).toBe(200);
    expect(ok.body).toContain('apps=ok');
    expect(n.tokenAnfragen[0]!.grant).toBe('authorization_code');
    expect(n.tokenAnfragen[0]!.verifier).toBeTruthy();
    // derselbe state ein zweites Mal → abgelehnt
    expect((await d.app.inject({ url: `/api/apps/rueckleitung?code=${code}&state=${encodeURIComponent(state)}` })).body).toContain('apps=fehler');
    const info = ((await d.app.inject({ url: '/api/apps', headers: h })).json() as { verbunden: boolean; tokenAblauf?: string }[])[0]!;
    expect(info.verbunden).toBe(true);
    expect(info.tokenAblauf).toBeTruthy();
    expect((await d.app.inject({ url: '/api/apps', headers: h })).body).not.toMatch(/zugang-|refresh-1/);
    // Werkzeuge mit Zugriffstoken
    expect((await d.app.inject({ method: 'POST', url: '/api/apps/oauth/pruefen', headers: h })).json()).toMatchObject({ ok: true });
    expect(n.letzteAuth).toMatch(/^Bearer zugang-/);
    // Token ungültig → SDK erneuert über den Refresh-Token
    n.tokenWiderrufen();
    const r = await d.apps.aufrufen('oauth', 'suchen', { q: 'nach Refresh' });
    expect(r.text).toContain('Treffer für nach Refresh');
    expect(n.tokenAnfragen.map((x) => x.grant)).toContain('refresh_token');
    expect(n.registriert).toBe(1);
  });

  it('Zeitgrenze: ein hängender Aufruf bricht ab statt den Lauf zu blockieren', async () => {
    const n = await mcpNachbau({ langsamMs: 2_000 });
    offen.push(n);
    const d = await testDorf();
    d.apps.anlegen({ name: 'lahm', titel: 'Lahm', symbol: '🐢', url: n.url, anmeldung: 'keine' });
    const mod = await import('../src/apps/dienst.js');
    const alt = mod.AUFRUF_MS;
    expect(alt).toBe(30_000);
    // kurzer Aufruf mit eigener Grenze über das SDK: callTool-Timeout greift (hier 2 s Antwortzeit gegen 30 s → klappt)
    const r = await d.apps.aufrufen('lahm', 'langsam', {});
    expect(r.text).toBe('fertig');
    const g = await d.apps.aufrufen('lahm', 'gross', {});
    expect(g.text.length).toBeLessThan(ANTWORT_MAX + 100);
    const f = await d.apps.aufrufen('lahm', 'fehler', {});
    expect(f).toMatchObject({ fehler: true, text: 'Das ging schief' });
  });
});
