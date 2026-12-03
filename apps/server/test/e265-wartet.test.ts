import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import type { WartetAuf } from '@dorf/shared';
import { cookieAus, ORIGIN, testDorf } from './hilfen.js';
import { passwortSetzen } from '../src/auth/passwort.js';
import { tagIn } from '../src/zeit.js';

/** E265: „Wartet auf dich“ – Freigaben, Rückfragen, neue Ergebnisse, fällige To-dos; Erledigtes fällt heraus */
async function dorf() {
  const d = await testDorf();
  fs.writeFileSync(path.join(d.vault.wurzel, 'Uni/aktionen/berater.md'), '---\nname: Berater\nmotor: claude-code\nstufe: klein\neingaben:\n  - name: frage\n    typ: langtext\n---\n{frage}');
  await passwortSetzen(d.db, d.uhr, 'e265-Passwort-sehr-lang');
  const r = await d.app.inject({ method: 'POST', url: '/api/anmeldung', headers: { origin: ORIGIN }, payload: { passwort: 'e265-Passwort-sehr-lang' } });
  return { ...d, h: { origin: ORIGIN, cookie: cookieAus(r.headers['set-cookie']) } };
}

describe('Wartet auf dich (E265)', () => {
  it('sammelt alles, was Leifs Zug ist, und lässt Erledigtes verschwinden', async () => {
    const d = await dorf();
    const holen = async () => (await d.app.inject({ url: '/api/wartet', headers: d.h })).json() as WartetAuf;
    expect((await holen()).gesamt).toBe(1); // nur die offene Wochenreview (Montag, E267)
    expect((await d.app.inject({ url: '/api/wartet' })).statusCode).toBe(401);

    // Ergebnis: ein Lauf auf Leifs Klick, Antwort noch nicht gesehen
    const a = (await d.agenten.aktionStarten('Uni/berater', { frage: 'Ergebnis bitte' })).chatId;
    await d.agenten.leerlauf();
    d.uhr.vor(1000);
    // Rückfrage in einem zweiten Chat
    const b = (await d.agenten.aktionStarten('Uni/berater', { frage: 'Mit Frage' })).chatId;
    await d.agenten.leerlauf();
    await d.agenten.rueckfrageStellen({ chatId: b, frage: 'Welche Farbe?', optionen: ['rot', 'blau'] });
    // Freigabe
    await d.agenten.freigaben.beantragen({ art: 'sonstiges', titel: 'Bezahlen', begruendung: 'Rechnung', inhalt: { beschreibung: 'Bitte zahlen' }, gebaeude: 'Bank' });
    // To-dos: überfällig, heute, morgen (zählt nicht), erledigt (zählt nicht)
    const heute = tagIn(d.uhr.jetzt());
    const gestern = tagIn(d.uhr.jetzt() - 86_400_000);
    const morgen = tagIn(d.uhr.jetzt() + 86_400_000);
    const neu = async (payload: object) => (await d.app.inject({ method: 'POST', url: '/api/todos', headers: d.h, payload })).json();
    await neu({ titel: 'Alt', faellig: gestern });
    const heuteTodo = await neu({ titel: 'Jetzt', faellig: heute, wichtig: true });
    await neu({ titel: 'Später', faellig: morgen });

    let w = await holen();
    expect(w.freigaben.map((f) => f.titel)).toEqual(['Bezahlen']);
    expect(w.rueckfragen).toHaveLength(1);
    expect(w.rueckfragen[0]).toMatchObject({ chatId: b, frage: 'Welche Farbe?', optionen: ['rot', 'blau'] });
    // der Chat mit Rückfrage steht nicht zusätzlich bei den Ergebnissen
    expect(w.ergebnisse.map((e) => e.chatId)).toEqual([a]);
    expect(w.faellig.map((t) => [t.titel, t.ueberfaellig])).toEqual([
      ['Jetzt', false],
      ['Alt', true],
    ]);
    expect(w.wochenreview).toBe('2026-11-16'); // Montag: Wochenreview noch offen (E267)
    expect(w.gesamt).toBe(1 + 1 + 1 + 2 + 1);

    // Rückfrage per Knopf beantworten
    const id = w.rueckfragen[0]!.id;
    expect((await d.app.inject({ method: 'POST', url: `/api/rueckfragen/${id}`, headers: d.h, payload: { nr: 1 } })).statusCode).toBe(200);
    expect((await d.app.inject({ method: 'POST', url: `/api/rueckfragen/${id}`, headers: d.h, payload: { nr: 0 } })).statusCode).toBe(409);
    expect((await d.app.inject({ method: 'POST', url: `/api/rueckfragen/${id}`, headers: d.h, payload: { nr: 'x' } })).statusCode).toBe(400);
    await d.agenten.leerlauf();
    // Ergebnis gesehen
    await d.app.inject({ method: 'POST', url: `/api/chats/${a}/gelesen`, headers: d.h, payload: {} });
    // To-do erledigt
    await d.app.inject({ method: 'PATCH', url: '/api/todos', headers: d.h, payload: { pfad: heuteTodo.pfad, basisVersion: heuteTodo.version, erledigt: true } });

    w = await holen();
    expect(w.rueckfragen).toHaveLength(0);
    expect(w.ergebnisse.map((e) => e.chatId)).not.toContain(a);
    expect(w.faellig.map((t) => t.titel)).toEqual(['Alt']);
  });
});
