import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import type { AblageEintrag } from '@dorf/shared';
import { cookieAus, ORIGIN, testDorf } from './hilfen.js';
import { passwortSetzen } from '../src/auth/passwort.js';
import { ABLAGE_MAX } from '../src/ablage.js';

/** E258: Zwischenablage – ablegen (Datei, Ordner, Chat, Text), Grenzen, Anhängen per Vault-Pfad in Chat/Aktion/Schreibtisch */
async function aufbau() {
  const d = await testDorf();
  await passwortSetzen(d.db, d.uhr, 'e258-Passwort-sehr-lang');
  const r = await d.app.inject({ method: 'POST', url: '/api/anmeldung', headers: { origin: ORIGIN }, payload: { passwort: 'e258-Passwort-sehr-lang' } });
  const h = { origin: ORIGIN, cookie: cookieAus(r.headers['set-cookie']) };
  fs.writeFileSync(path.join(d.vault.wurzel, 'Uni/aktionen/frag.md'), '---\nname: Frag\nmotor: claude-code\nstufe: klein\n---\nAntworte kurz.');
  fs.writeFileSync(path.join(d.vault.wurzel, 'Bibliothek/skript.md'), '# Skript\n\nKapitel 1');
  const post = (url: string, payload: unknown) => d.app.inject({ method: 'POST', url, headers: h, payload: payload as object });
  return { d, h, post };
}

describe('Zwischenablage (E258)', () => {
  it('Datei, Ordner, Chat, Text ablegen; gleiche Datei nur einmal; unbekannte Pfade abgelehnt; Live-Ereignis', async () => {
    const { d, h, post } = await aufbau();
    expect((await post('/api/ablage', { art: 'datei', pfad: 'Bibliothek/skript.md' })).json()).toMatchObject({ art: 'datei', titel: 'skript.md', gebaeude: 'Bibliothek' });
    expect((await post('/api/ablage', { art: 'ordner', pfad: 'Bibliothek' })).statusCode).toBe(200);
    expect((await post('/api/ablage', { art: 'datei', pfad: 'Bibliothek' })).statusCode).toBe(400); // Ordner ist keine Datei
    expect((await post('/api/ablage', { art: 'datei', pfad: 'Gibt/es/nicht.md' })).statusCode).toBe(400);
    expect((await post('/api/ablage', { art: 'datei', pfad: '../ausserhalb.md' })).statusCode).toBe(400);
    // Chat: wird gespiegelt, damit er als Vault-Pfad angehängt werden kann
    const { chatId } = await d.agenten.aktionStarten('Uni/frag', {}, 'klick');
    await d.agenten.leerlauf();
    const c = (await post('/api/ablage', { art: 'chat', chatId })).json() as AblageEintrag;
    expect(c.pfad).toMatch(/^Uni\/chats\/.+\.md$/);
    expect(fs.existsSync(path.join(d.vault.wurzel, c.pfad!))).toBe(true);
    expect((await post('/api/ablage', { art: 'chat', chatId: 'gibtsnicht' })).statusCode).toBe(404);
    expect((await post('/api/ablage', { art: 'text', text: 'Eine markierte Stelle\nüber zwei Zeilen', quelle: 'Bibliothek/skript.md' })).json()).toMatchObject({ art: 'text', titel: 'Eine markierte Stelle über zwei Zeilen' });
    // gleiche Datei erneut → nur nach oben, nicht doppelt
    await post('/api/ablage', { art: 'datei', pfad: 'Bibliothek/skript.md' });
    const l = (await d.app.inject({ url: '/api/ablage', headers: h })).json() as AblageEintrag[];
    expect(l.map((x) => x.art)).toEqual(['datei', 'text', 'chat', 'ordner']);
    // entfernen, leeren
    expect((await d.app.inject({ method: 'DELETE', url: `/api/ablage/${l[1]!.id}`, headers: h })).statusCode).toBe(200);
    expect(((await d.app.inject({ url: '/api/ablage', headers: h })).json() as unknown[]).length).toBe(3);
    await post('/api/ablage/leeren', {});
    expect((await d.app.inject({ url: '/api/ablage', headers: h })).json()).toEqual([]);
    // ohne Sitzung nichts
    expect((await d.app.inject({ url: '/api/ablage' })).statusCode).toBe(401);
  });

  it('höchstens ABLAGE_MAX Einträge (älteste fallen weg)', async () => {
    const { d, h, post } = await aufbau();
    for (let i = 0; i < ABLAGE_MAX + 5; i++) await post('/api/ablage', { art: 'text', text: `Stelle ${i}` });
    const l = (await d.app.inject({ url: '/api/ablage', headers: h })).json() as AblageEintrag[];
    expect(l).toHaveLength(ABLAGE_MAX);
    expect(l[0]!.text).toBe(`Stelle ${ABLAGE_MAX + 4}`);
  });

  it('Anhängen per Vault-Pfad: Chat-Nachricht (JSON + multipart), Aktion starten, Schreibtisch – unbekannte Pfade abgelehnt', async () => {
    const { d, h, post } = await aufbau();
    const { chatId } = await d.agenten.aktionStarten('Uni/frag', {}, 'klick');
    await d.agenten.leerlauf();
    expect((await post(`/api/chats/${chatId}/nachricht`, { text: 'Lies das', anhaenge: ['Gibt/es/nicht.md'] })).statusCode).toBe(400);
    expect((await post(`/api/chats/${chatId}/nachricht`, { text: 'Lies das', anhaenge: ['Bibliothek/skript.md'] })).statusCode).toBe(200);
    await d.agenten.leerlauf();
    const lauf = d.db.prepare('SELECT anhaenge_json FROM laeufe WHERE chat_id = ? ORDER BY nummer DESC LIMIT 1').get(chatId) as { anhaenge_json: string };
    expect(JSON.parse(lauf.anhaenge_json)).toEqual(['Bibliothek/skript.md']);
    // multipart mit Feld „pfad“ neben einer hochgeladenen Datei
    const grenze = '----e258';
    const koerper = [`--${grenze}`, 'Content-Disposition: form-data; name="text"', '', 'Beides', `--${grenze}`, 'Content-Disposition: form-data; name="pfad"', '', 'Bibliothek/skript.md', `--${grenze}`, 'Content-Disposition: form-data; name="datei"; filename="neu.txt"', 'Content-Type: text/plain', '', 'hallo', `--${grenze}--`, ''].join('\r\n');
    const m = await d.app.inject({ method: 'POST', url: `/api/chats/${chatId}/nachricht`, headers: { ...h, 'content-type': `multipart/form-data; boundary=${grenze}` }, payload: koerper });
    expect(m.statusCode).toBe(200);
    await d.agenten.leerlauf();
    const l2 = d.db.prepare('SELECT anhaenge_json FROM laeufe WHERE chat_id = ? ORDER BY nummer DESC LIMIT 1').get(chatId) as { anhaenge_json: string };
    const a2 = JSON.parse(l2.anhaenge_json) as string[];
    expect(a2).toContain('Bibliothek/skript.md');
    expect(a2.some((p) => p.endsWith('/neu.txt'))).toBe(true);
    // Aktion mit Anhang starten
    const s = (await post('/api/aktionen/starten', { id: 'Uni/frag', anhaenge: ['Bibliothek/skript.md'] })).json() as { chatId: string };
    const chat = d.db.prepare('SELECT anhaenge_json FROM chats WHERE id = ?').get(s.chatId) as { anhaenge_json: string };
    expect(JSON.parse(chat.anhaenge_json)).toContain('Bibliothek/skript.md');
    expect((await post('/api/aktionen/starten', { id: 'Uni/frag', anhaenge: ['nix.md'] })).statusCode).toBe(400);
    // Schreibtisch (JSON)
    expect((await post('/api/schreibtisch', { text: 'Fass das zusammen', anhaenge: ['nix.md'] })).statusCode).toBe(400);
    expect((await post('/api/schreibtisch', { text: 'Fass das zusammen', anhaenge: ['Bibliothek/skript.md'] })).statusCode).toBe(200);
    await d.agenten.leerlauf();
  });
});
