import { describe, expect, it } from 'vitest';
import { cookieAus, ORIGIN, testDorf } from './hilfen.js';
import { passwortSetzen } from '../src/auth/passwort.js';

/** E266: Vorlagen speichern (geprüft, Live) und Vorschläge aus Leifs eigenen Aufträgen am Schreibtisch */
describe('Auftrags-Vorlagen (E266)', () => {
  it('speichert geprüft und schlägt Wiederkehrendes vor – nichts Fremdes', async () => {
    const d = await testDorf();
    await passwortSetzen(d.db, d.uhr, 'e266-Passwort-sehr-lang');
    const r = await d.app.inject({ method: 'POST', url: '/api/anmeldung', headers: { origin: ORIGIN }, payload: { passwort: 'e266-Passwort-sehr-lang' } });
    const h = { origin: ORIGIN, cookie: cookieAus(r.headers['set-cookie']) };

    expect((await d.app.inject({ url: '/api/vorlagen', headers: h })).json()).toEqual([]);
    const gut = [{ id: 'skript', titel: 'Skript zusammenfassen', text: 'Fass {datei} in 5 Punkten zusammen' }];
    expect((await d.app.inject({ method: 'PUT', url: '/api/vorlagen', headers: h, payload: gut })).statusCode).toBe(200);
    expect((await d.app.inject({ url: '/api/vorlagen', headers: h })).json()).toEqual(gut);
    expect((await d.app.inject({ method: 'PUT', url: '/api/vorlagen', headers: h, payload: [...gut, gut[0]] })).statusCode).toBe(400);
    expect((await d.app.inject({ method: 'PUT', url: '/api/vorlagen', headers: h, payload: [{ id: 'A B', titel: 'x', text: 'y' }] })).statusCode).toBe(400);
    expect((await d.app.inject({ method: 'PUT', url: '/api/vorlagen', headers: h, payload: [{ ...gut[0], extra: 1 }] })).statusCode).toBe(400);
    expect((await d.app.inject({ method: 'PUT', url: '/api/vorlagen', payload: gut })).statusCode).toBe(403);
    expect((await d.app.inject({ method: 'PUT', url: '/api/vorlagen', headers: { origin: ORIGIN }, payload: gut })).statusCode).toBe(401);

    for (const t of ['Wetter für Linz morgen?', 'Wetter für Linz morgen?', 'Wetter für Linz morgen?']) await d.schreibtisch.anlegen({ text: t, quelle: 'app' });
    for (const t of ['Fass Skript Logik zusammen', 'Fass Skript Mathe zusammen', 'Fass Skript Physik zusammen']) await d.schreibtisch.anlegen({ text: t, quelle: 'telegram' });
    for (let i = 0; i < 3; i++) await d.schreibtisch.anlegen({ text: 'Weitergeleitet: Rechnung prüfen', quelle: 'telegram', fremd: true });
    const v = (await d.app.inject({ url: '/api/vorlagen/vorschlaege', headers: h })).json() as { text: string; anzahl: number }[];
    // die Vorlage „Fass {datei} in …“ hat einen anderen Anfang als „Fass Skript …“ – darum bleibt der Vorschlag
    expect(v.map((x) => x.text).sort()).toEqual(['Fass Skript {details}', 'Wetter für Linz morgen?']);
    expect(v.every((x) => x.anzahl === 3)).toBe(true);
  });
});
