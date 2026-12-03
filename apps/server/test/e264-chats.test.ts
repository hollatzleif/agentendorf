import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { cookieAus, ORIGIN, testDorf } from './hilfen.js';
import { passwortSetzen } from '../src/auth/passwort.js';

/** E264: ungelesen, gelesen, anheften, umbenennen, archivieren; offene Rückfrage gilt mit Leifs Antwort als beantwortet */
async function dorf() {
  const d = await testDorf();
  fs.writeFileSync(path.join(d.vault.wurzel, 'Uni/aktionen/berater.md'), '---\nname: Berater\nmotor: claude-code\nstufe: klein\neingaben:\n  - name: frage\n    typ: langtext\n---\n{frage}');
  await passwortSetzen(d.db, d.uhr, 'e264-Passwort-sehr-lang');
  const r = await d.app.inject({ method: 'POST', url: '/api/anmeldung', headers: { origin: ORIGIN }, payload: { passwort: 'e264-Passwort-sehr-lang' } });
  return { ...d, h: { origin: ORIGIN, cookie: cookieAus(r.headers['set-cookie']) } };
}

describe('Chats verwalten (E264)', () => {
  it('Antwort eines Modells → ungelesen, bis Leif hineinsieht; Leifs Nachricht macht gelesen', async () => {
    const d = await dorf();
    const a = (await d.agenten.aktionStarten('Uni/berater', { frage: 'Erste' })).chatId;
    await d.agenten.leerlauf();
    d.uhr.vor(1000);
    expect(d.agenten.chatListe({ gebaeude: 'Uni' }).find((c) => c.id === a)?.ungelesen).toBe(true);
    expect(d.agenten.ungelesen()).toEqual({ gesamt: 1, jeGebaeude: { Uni: 1 } });
    expect(d.agenten.letzteChats(5).find((c) => c.id === a)?.ungelesen).toBe(true);
    const g = await d.app.inject({ method: 'POST', url: `/api/chats/${a}/gelesen`, headers: d.h, payload: {} });
    expect(g.statusCode).toBe(200);
    expect(d.agenten.chatListe({ gebaeude: 'Uni' }).find((c) => c.id === a)?.ungelesen).toBeUndefined();
    expect(d.agenten.ungelesen().gesamt).toBe(0);
    // neue Antwort → wieder ungelesen
    d.uhr.vor(1000);
    d.agenten.nachrichtSenden(a, 'Weiter');
    d.uhr.vor(1000); // die Antwort kommt später als Leifs Nachricht
    await d.agenten.leerlauf();
    d.uhr.vor(1000);
    expect(d.agenten.ungelesen().gesamt).toBe(1);
    const alle = await d.app.inject({ method: 'POST', url: '/api/chats/alle-gelesen', headers: d.h, payload: {} });
    expect(alle.json()).toEqual({ anzahl: 1 });
    expect(d.agenten.ungelesen().gesamt).toBe(0);
  });

  it('Chats ohne Leifs Klick (Rundgang, Automatik) zählen nicht als ungelesen', async () => {
    const d = await dorf();
    await d.agenten.aktionStarten('Uni/berater', { frage: 'still' }, 'zeitplan');
    await d.agenten.leerlauf();
    d.uhr.vor(1000);
    expect(d.agenten.ungelesen().gesamt).toBe(0);
  });

  it('anheften steht oben, umbenennen, archivieren versteckt – neue Nachricht holt aus dem Archiv; Suche findet Archiviertes', async () => {
    const d = await dorf();
    const ids: string[] = [];
    for (const f of ['Alpha', 'Beta', 'Gamma']) {
      d.uhr.vor(60_000);
      ids.push((await d.agenten.aktionStarten('Uni/berater', { frage: f })).chatId);
      await d.agenten.leerlauf();
    }
    const patch = (id: string, payload: unknown) => d.app.inject({ method: 'PATCH', url: `/api/chats/${id}`, headers: d.h, payload: payload as object });
    expect((await patch(ids[0]!, { angeheftet: true })).statusCode).toBe(200);
    expect(d.agenten.chatListe({ gebaeude: 'Uni' }).map((c) => c.id)).toEqual([ids[0], ids[2], ids[1]]);
    expect((await patch(ids[0]!, { titel: '  Mein   Thema ' })).json().titel).toBe('Mein Thema');
    expect((await patch(ids[0]!, { titel: '   ' })).statusCode).toBe(400);
    expect((await patch(ids[0]!, { unbekannt: 1 })).statusCode).toBe(400);

    await patch(ids[2]!, { archiviert: true });
    expect(d.agenten.chatListe({ gebaeude: 'Uni' }).map((c) => c.id)).not.toContain(ids[2]);
    expect(d.agenten.chatListe({ gebaeude: 'Uni', archiv: true }).map((c) => c.id)).toEqual([ids[2]]);
    expect(d.agenten.letzteChats(10).map((c) => c.id)).not.toContain(ids[2]);
    expect(d.agenten.ungelesen().jeGebaeude.Uni).toBe(2); // archiviert = gelesen
    expect(d.agenten.chatListe({ q: 'Gamma' }).map((c) => c.id)).toEqual([ids[2]]);
    const l = await d.app.inject({ url: '/api/chats?gebaeude=Uni&archiv=1', headers: d.h });
    expect(l.json().map((c: { id: string }) => c.id)).toEqual([ids[2]]);

    d.uhr.vor(60_000);
    d.agenten.nachrichtSenden(ids[2]!, 'Doch noch eine Frage');
    expect(d.agenten.chatListe({ gebaeude: 'Uni' }).map((c) => c.id)).toContain(ids[2]);
    await d.agenten.leerlauf();
  });

  it('eine offene Rückfrage gilt als beantwortet, sobald Leif in den Chat schreibt', async () => {
    const d = await dorf();
    const a = (await d.agenten.aktionStarten('Uni/berater', { frage: 'x' })).chatId;
    await d.agenten.leerlauf();
    await d.agenten.rueckfrageStellen({ chatId: a, frage: 'Welche Farbe?', optionen: ['rot', 'blau'] });
    const id = (d.db.prepare('SELECT id FROM rueckfragen WHERE chat_id = ?').get(a) as { id: string }).id;
    d.agenten.nachrichtSenden(a, 'grün bitte');
    expect((d.db.prepare('SELECT antwort FROM rueckfragen WHERE id = ?').get(id) as { antwort: string }).antwort).toBe('grün bitte');
    expect(() => d.agenten.rueckfrageBeantworten(id, 0)).toThrow(/Schon beantwortet/);
    await d.agenten.leerlauf();
  });
});
