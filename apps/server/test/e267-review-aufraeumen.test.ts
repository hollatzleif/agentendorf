import { describe, expect, it } from 'vitest';
import type { NutzungAntwort, WartetAuf, WochenreviewStand } from '@dorf/shared';
import { cookieAus, ORIGIN, testDorf } from './hilfen.js';
import { passwortSetzen } from '../src/auth/passwort.js';
import { planungsWoche } from '../src/wochenreview.js';

/** E267: Wochenreview-Stand auf dem Server (+ „Wartet auf dich“ So/Mo), Nutzung zählen, Gebäude/Reiter ausblenden */
const TAG = 86_400_000;
async function dorf() {
  const d = await testDorf(); // TestUhr: Montag, 16.11.2026, 13:00 Wien
  await passwortSetzen(d.db, d.uhr, 'e267-Passwort-sehr-lang');
  const r = await d.app.inject({ method: 'POST', url: '/api/anmeldung', headers: { origin: ORIGIN }, payload: { passwort: 'e267-Passwort-sehr-lang' } });
  return { ...d, h: { origin: ORIGIN, cookie: cookieAus(r.headers['set-cookie']) } };
}

describe('Wochenreview (E267)', () => {
  it('Planungswoche: Montag dieser Woche, sonntags die kommende', () => {
    const mo = Date.UTC(2026, 10, 16, 12);
    expect(planungsWoche(mo)).toBe('2026-11-16');
    expect(planungsWoche(mo + 3 * TAG)).toBe('2026-11-16');
    expect(planungsWoche(mo + 5 * TAG)).toBe('2026-11-16'); // Samstag
    expect(planungsWoche(mo + 6 * TAG)).toBe('2026-11-23'); // Sonntag → kommende Woche
  });

  it('Schritte und „fertig“ je Woche; offen in „Wartet auf dich“ nur So/Mo', async () => {
    const d = await dorf();
    const get = async () => (await d.app.inject({ url: '/api/wochenreview', headers: d.h })).json() as WochenreviewStand;
    const put = (payload: object) => d.app.inject({ method: 'PUT', url: '/api/wochenreview', headers: d.h, payload });
    const wartet = async () => (await d.app.inject({ url: '/api/wartet', headers: d.h })).json() as WartetAuf;

    expect(await get()).toEqual({ woche: '2026-11-16', schritte: [] });
    expect((await wartet()).wochenreview).toBe('2026-11-16'); // Montag, noch offen
    expect((await put({ schritte: ['ziele', 'rueckblick', 'ziele'] })).json()).toEqual({ woche: '2026-11-16', schritte: ['rueckblick', 'ziele'] });
    expect((await put({ schritte: ['quatsch'] })).statusCode).toBe(400);
    expect((await put({ schritte: [], extra: 1 })).statusCode).toBe(400);
    await put({ schritte: ['rueckblick', 'ziele', 'aufraeumen', 'verteilen', 'gewohnheiten'], fertig: true });
    expect((await get()).fertig).toBe(d.uhr.jetzt());
    expect((await wartet()).wochenreview).toBeUndefined();
    // Schritt abhaken ohne „fertig“ lässt „fertig“ stehen
    await put({ schritte: ['ziele'] });
    expect((await get()).fertig).toBeDefined();

    // Dienstag: nicht mehr erinnern; Sonntag: neue Planungswoche, wieder offen
    d.uhr.vor(TAG);
    expect((await wartet()).wochenreview).toBeUndefined();
    d.uhr.vor(5 * TAG);
    expect(await get()).toEqual({ woche: '2026-11-23', schritte: [] });
    expect((await wartet()).wochenreview).toBe('2026-11-23');
  });
});

describe('Aufräumen (E267)', () => {
  it('zählt gebündelt je Tag, fasst Zeiträume zusammen, prüft Schlüssel', async () => {
    const d = await dorf();
    const post = (zaehler: object) => d.app.inject({ method: 'POST', url: '/api/nutzung', headers: d.h, payload: { zaehler } });
    expect((await post({ 'gebaeude:Uni': 3, 'reiter:Uni/karten': 2, 'seite:/heute': 1 })).statusCode).toBe(200);
    d.uhr.vor(TAG);
    await post({ 'gebaeude:Uni': 2 });
    expect((await post({ 'quatsch:x': 1 })).statusCode).toBe(400);
    expect((await post({ 'seite:/heute': 0 })).statusCode).toBe(400);
    expect((await post(Object.fromEntries(Array.from({ length: 101 }, (_, i) => [`seite:/s${i}`, 1])))).statusCode).toBe(400);
    const n = (await d.app.inject({ url: '/api/nutzung?tage=30', headers: d.h })).json() as NutzungAntwort;
    expect(n.seit).toBe('2026-11-16');
    expect(n.eintraege[0]).toEqual({ schluessel: 'gebaeude:Uni', anzahl: 5, zuletzt: '2026-11-17' });
    const eins = (await d.app.inject({ url: '/api/nutzung?tage=1', headers: d.h })).json() as NutzungAntwort;
    expect(eins.eintraege).toEqual([{ schluessel: 'gebaeude:Uni', anzahl: 2, zuletzt: '2026-11-17' }]);
    // älter als 400 Tage wird beim nächsten Zählen gelöscht
    d.db.prepare("INSERT INTO nutzung (tag, schluessel, anzahl) VALUES ('2025-10-01', 'seite:/alt', 9)").run();
    await post({ 'seite:/heute': 1 });
    expect(d.db.prepare("SELECT COUNT(*) AS n FROM nutzung WHERE schluessel = 'seite:/alt'").get()).toEqual({ n: 0 });
  });

  it('ausblenden: geprüft, ohne Doppelte, für alle Geräte', async () => {
    const d = await dorf();
    const put = (payload: object) => d.app.inject({ method: 'PUT', url: '/api/ausgeblendet', headers: d.h, payload });
    expect((await d.app.inject({ url: '/api/ausgeblendet', headers: d.h })).json()).toEqual({ gebaeude: [], reiter: [] });
    expect((await put({ gebaeude: ['Corpshaus', 'Corpshaus'], reiter: ['Uni/karten'] })).json()).toEqual({ gebaeude: ['Corpshaus'], reiter: ['Uni/karten'] });
    expect((await put({ reiter: ['ohne-schraegstrich'] })).statusCode).toBe(400);
    expect((await d.app.inject({ url: '/api/ausgeblendet', headers: d.h })).json()).toEqual({ gebaeude: ['Corpshaus'], reiter: ['Uni/karten'] });
  });
});
