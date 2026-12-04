import { describe, expect, it } from 'vitest';
import { AUSSEHEN_STANDARD, DORF_STILE, DORF_STIL_NAMEN } from '@dorf/shared';
import { testDorf } from './hilfen.js';
import { kopf } from './etappe7.test.js';

/** E224: Aussehen – speichern, prüfen (Zod), Standardwerte auffüllen, kein Nachladen von außen im eigenen CSS, Live-Ereignis */
describe('Aussehen (E224)', () => {
  it('Standard, speichern, auffüllen, ungültig, CSS ohne url()/@import', async () => {
    const d = await testDorf();
    const h = await kopf(d);
    expect((await d.app.inject({ url: '/api/aussehen', headers: h })).json()).toEqual(AUSSEHEN_STANDARD);
    const ereignisse: string[] = [];
    const senden = d.hub.senden.bind(d.hub);
    d.hub.senden = (e) => {
      ereignisse.push(e.typ);
      senden(e);
    };
    const r = await d.app.inject({ method: 'PUT', url: '/api/aussehen', headers: h, payload: { vorlage: 'nacht', groesse: 18, farben: { akzent: '#ff0000' }, css: '.kopf { color: red; }' } });
    expect(r.statusCode).toBe(200);
    expect(r.json()).toMatchObject({ vorlage: 'nacht', groesse: 18, farben: { akzent: '#ff0000' }, dichte: 'normal', schatten: 'spiel' });
    expect((await d.app.inject({ url: '/api/aussehen', headers: h })).json()).toMatchObject({ vorlage: 'nacht', groesse: 18 });
    expect(ereignisse).toContain('aussehen.geaendert');
    for (const schlecht of [{ vorlage: 'gibtsnicht' }, { groesse: 40 }, { farben: { akzent: 'rot' } }, { farben: { unbekannt: '#000000' } }, { css: '@import "https://x.example/a.css";' }, { css: 'body { background: url(https://x.example/a.png) }' }, { fremd: 1 }]) {
      const x = await d.app.inject({ method: 'PUT', url: '/api/aussehen', headers: h, payload: schlecht });
      expect(x.statusCode, JSON.stringify(schlecht)).toBe(400);
    }
    // Meine Looks
    expect((await d.app.inject({ url: '/api/aussehen/looks', headers: h })).json()).toEqual([]);
    const l = await d.app.inject({ method: 'PUT', url: '/api/aussehen/looks', headers: h, payload: [{ name: 'Abends', aussehen: { vorlage: 'mitternacht' } }] });
    expect(l.statusCode).toBe(200);
    expect(l.json()[0]).toMatchObject({ name: 'Abends', aussehen: { vorlage: 'mitternacht', groesse: 16 } });
    expect((await d.app.inject({ method: 'PUT', url: '/api/aussehen/looks', headers: h, payload: [{ name: '', aussehen: {} }] })).statusCode).toBe(400);
    expect((await d.app.inject({ method: 'PUT', url: '/api/aussehen/looks', headers: h, payload: Array.from({ length: 21 }, (_, i) => ({ name: `L${i}`, aussehen: {} })) })).statusCode).toBe(400);
    // ohne Sitzung nichts
    expect((await d.app.inject({ url: '/api/aussehen' })).statusCode).toBe(401);
  });
  it('E270: Dorf-Stil – jeder bekannte Stil angenommen, Unbekanntes abgelehnt, fehlt = klassisch, bleibt gespeichert', async () => {
    const d = await testDorf();
    const h = await kopf(d);
    expect((await d.app.inject({ url: '/api/aussehen', headers: h })).json()).toMatchObject({ dorfStil: 'klassisch' });
    expect(DORF_STILE).toHaveLength(14);
    for (const id of DORF_STILE) {
      const r = await d.app.inject({ method: 'PUT', url: '/api/aussehen', headers: h, payload: { dorfStil: id } });
      expect(r.statusCode, id).toBe(200);
      expect(r.json()).toMatchObject({ dorfStil: id });
      expect(DORF_STIL_NAMEN[id].name.length, id).toBeGreaterThan(2);
    }
    expect((await d.app.inject({ url: '/api/aussehen', headers: h })).json()).toMatchObject({ dorfStil: DORF_STILE[DORF_STILE.length - 1] });
    for (const schlecht of [{ dorfStil: 'lego' }, { dorfStil: 3 }, { dorfStil: '' }]) {
      const x = await d.app.inject({ method: 'PUT', url: '/api/aussehen', headers: h, payload: schlecht });
      expect(x.statusCode, JSON.stringify(schlecht)).toBe(400);
    }
    // älterer Client ohne das Feld → klassisch
    const alt = await d.app.inject({ method: 'PUT', url: '/api/aussehen', headers: h, payload: { vorlage: 'spiel' } });
    expect(alt.json()).toMatchObject({ dorfStil: 'klassisch' });
  });

  it('E240: Oberfläche „design“ – dorf/apple angenommen, Unbekanntes abgelehnt, fehlt = dorf', async () => {
    const d = await testDorf();
    const h = await kopf(d);
    expect((await d.app.inject({ url: '/api/aussehen', headers: h })).json()).toMatchObject({ design: 'dorf' });
    const r = await d.app.inject({ method: 'PUT', url: '/api/aussehen', headers: h, payload: { design: 'apple', vorlage: 'nacht' } });
    expect(r.statusCode).toBe(200);
    expect(r.json()).toMatchObject({ design: 'apple', vorlage: 'nacht' });
    expect((await d.app.inject({ url: '/api/aussehen', headers: h })).json()).toMatchObject({ design: 'apple' });
    for (const schlecht of [{ design: 'material' }, { design: 1 }, { design: '' }]) {
      const x = await d.app.inject({ method: 'PUT', url: '/api/aussehen', headers: h, payload: schlecht });
      expect(x.statusCode, JSON.stringify(schlecht)).toBe(400);
    }
    // ohne design (älterer Client) → Dorf
    const alt = await d.app.inject({ method: 'PUT', url: '/api/aussehen', headers: h, payload: { vorlage: 'spiel' } });
    expect(alt.json()).toMatchObject({ design: 'dorf' });
    // Meine Looks merken die Oberfläche mit
    const l = await d.app.inject({ method: 'PUT', url: '/api/aussehen/looks', headers: h, payload: [{ name: 'Apfel', aussehen: { design: 'apple' } }] });
    expect(l.json()[0]).toMatchObject({ aussehen: { design: 'apple' } });
  });
});
