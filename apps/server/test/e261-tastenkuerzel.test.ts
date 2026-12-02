import { describe, expect, it } from 'vitest';
import { kuerzelPruefen, schrittZerlegen } from '@dorf/shared';
import { cookieAus, ORIGIN, testDorf } from './hilfen.js';
import { passwortSetzen } from '../src/auth/passwort.js';

/** E261: Tastenkürzel – Form der Kürzel, Speichern für alle Geräte, Grenzen, Live-Ereignis */
describe('Tastenkürzel (E261)', () => {
  it('Kürzel: Tasten, Folgen, Maustasten, Rad – Unsinn abgelehnt', () => {
    for (const k of ['Mod+K', 'G H', '?', 'Alt+Shift+T', 'Maus4', 'Mod+RadHoch', 'Alt+BildRunter', 'F', 'Mod++', 'F12', 'Ctrl+Alt+PfeilRechts', 'A B C']) expect(kuerzelPruefen(k), k).toBeNull();
    expect(schrittZerlegen('Mod++')).toEqual({ mods: ['Mod'], taste: '+' });
    expect(kuerzelPruefen('Hyper+K')).toMatch(/Zusatztaste/);
    expect(kuerzelPruefen('Mod+Mod+K')).toMatch(/Doppelte/);
    expect(kuerzelPruefen('G Maus4')).toMatch(/Maustasten/);
    expect(kuerzelPruefen('A B C D')).toMatch(/3 Schritte/);
    expect(kuerzelPruefen('Mod+Ü')).toMatch(/Unbekannte Taste/);
    expect(kuerzelPruefen('')).toBeTruthy();
  });

  it('GET/PUT /api/tastenkuerzel: gespeichert, geprüft, Live-Ereignis, nur mit Sitzung', async () => {
    const d = await testDorf();
    await passwortSetzen(d.db, d.uhr, 'e261-Passwort-sehr-lang');
    const r = await d.app.inject({ method: 'POST', url: '/api/anmeldung', headers: { origin: ORIGIN }, payload: { passwort: 'e261-Passwort-sehr-lang' } });
    const h = { origin: ORIGIN, cookie: cookieAus(r.headers['set-cookie']) };
    expect((await d.app.inject({ url: '/api/tastenkuerzel', headers: h })).json()).toEqual({});
    const ereignisse: string[] = [];
    const senden = d.hub.senden.bind(d.hub);
    d.hub.senden = (e) => (ereignisse.push(e.typ), senden(e));
    const belegung = { 'seite:/bibliothek': ['G B', 'Maus4'], 'aktion:Uni/lernen': ['Alt+L'], hilfe: [] };
    const p = await d.app.inject({ method: 'PUT', url: '/api/tastenkuerzel', headers: h, payload: belegung });
    expect(p.statusCode, p.body).toBe(200);
    expect((await d.app.inject({ url: '/api/tastenkuerzel', headers: h })).json()).toEqual(belegung);
    expect(ereignisse).toContain('tastenkuerzel.geaendert');
    expect((await d.app.inject({ method: 'PUT', url: '/api/tastenkuerzel', headers: h, payload: { x: ['Hyper+K'] } })).statusCode).toBe(400);
    expect((await d.app.inject({ method: 'PUT', url: '/api/tastenkuerzel', headers: h, payload: { x: ['A', 'B', 'C', 'D'] } })).statusCode).toBe(400);
    expect((await d.app.inject({ method: 'PUT', url: '/api/tastenkuerzel', headers: { origin: ORIGIN }, payload: {} })).statusCode).toBe(401);
    expect((await d.app.inject({ url: '/api/tastenkuerzel', headers: h })).json()).toEqual(belegung);
  });
});
