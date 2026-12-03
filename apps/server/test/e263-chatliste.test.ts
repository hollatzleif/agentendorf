import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { cookieAus, ORIGIN, testDorf } from './hilfen.js';
import { passwortSetzen } from '../src/auth/passwort.js';
import { trefferStelle } from '../src/agenten/dienst.js';

/** E263: Chats nach letzter Aktivität, Suche über Titel und Nachrichten, Vorschau ohne Arbeitsanweisung */
async function dorf() {
  const d = await testDorf();
  fs.writeFileSync(
    path.join(d.vault.wurzel, 'Uni/aktionen/berater.md'),
    '---\nname: Berater\nmotor: claude-code\nstufe: klein\neingaben:\n  - name: frage\n    typ: langtext\n---\nGeheime Arbeitsanweisung Zebra. Frage:\n\n{frage}',
  );
  return d;
}

describe('Chat-Liste (E263)', () => {
  it('ein alter Chat mit neuer Nachricht steht wieder ganz oben – auch wenn noch ein Lauf läuft (Warteschlange)', async () => {
    const d = await dorf();
    const ids: string[] = [];
    for (const f of ['Erste', 'Zweite', 'Dritte']) {
      d.uhr.vor(60_000);
      ids.push((await d.agenten.aktionStarten('Uni/berater', { frage: `${f} Frage` })).chatId);
      await d.agenten.leerlauf();
    }
    expect(d.agenten.chatListe({ gebaeude: 'Uni' }).map((c) => c.id)).toEqual([ids[2], ids[1], ids[0]]);
    d.uhr.vor(60_000);
    await d.agenten.nachrichtSenden(ids[0]!, 'Noch etwas zum Ersten');
    // sofort oben (nicht erst, wenn der Lauf fertig ist)
    expect(d.agenten.chatListe({ gebaeude: 'Uni' })[0]!.id).toBe(ids[0]);
    expect(d.agenten.chatListe()[0]!.id).toBe(ids[0]);
    await d.agenten.leerlauf();
    // läuft etwas, kommt die Nachricht in die Warteschlange – der Chat rückt trotzdem nach oben
    d.uhr.vor(60_000);
    await d.agenten.nachrichtSenden(ids[1]!, '[warte 200] lange Arbeit');
    d.uhr.vor(60_000);
    await d.agenten.nachrichtSenden(ids[2]!, '[warte 200] auch lang');
    d.uhr.vor(60_000);
    const r = await d.agenten.nachrichtSenden(ids[1]!, 'Nachschub');
    if (r.wartend) expect(d.agenten.chatListe({ gebaeude: 'Uni' })[0]!.id).toBe(ids[1]);
    await d.agenten.leerlauf();
  });

  it('Vorschau = letzte Nachricht, nie die Arbeitsanweisung; Suche findet Titel und Nachrichtentext mit Trefferstelle', async () => {
    const d = await dorf();
    const a = (await d.agenten.aktionStarten('Uni/berater', { frage: 'Wie lerne ich Regression?' })).chatId;
    await d.agenten.leerlauf();
    d.uhr.vor(60_000);
    const b = (await d.agenten.aktionStarten('Uni/berater', { frage: 'Was kostet ein Quantum-ETF?' })).chatId;
    await d.agenten.leerlauf();
    await d.agenten.nachrichtSenden(b, 'Und wie hoch ist die TER beim Vanguard-Fonds genau?');
    await d.agenten.leerlauf();

    const liste = d.agenten.chatListe({ gebaeude: 'Uni' });
    for (const c of liste) {
      expect(c.vorschau).toBeTruthy();
      expect(c.vorschau).not.toContain('Zebra');
    }

    const h = await kopf(d);
    const suche = async (q: string) => (await d.app.inject({ url: `/api/chats?q=${encodeURIComponent(q)}`, headers: h })).json() as { id: string; treffer?: string }[];
    const v = await suche('vanguard');
    expect(v.map((c) => c.id)).toEqual([b]);
    expect(v[0]!.treffer).toContain('Vanguard');
    // mehrere Wörter: alle müssen vorkommen (gern in verschiedenen Nachrichten)
    expect((await suche('Vanguard Quantum')).map((c) => c.id)).toEqual([b]);
    expect(await suche('Vanguard Regression')).toEqual([]);
    expect((await suche('Regression')).map((c) => c.id)).toEqual([a]);
    // Sonderzeichen sind keine Platzhalter
    expect(await suche('%')).toEqual([]);
    expect(await suche('_')).toEqual([]);
  });

  it('trefferStelle schneidet um den Treffer', () => {
    const t = `${'a '.repeat(100)}Schlüsselwort${' b'.repeat(100)}`;
    const s = trefferStelle(t, 'schlüssel', 10);
    expect(s.startsWith('…')).toBe(true);
    expect(s.endsWith('…')).toBe(true);
    expect(s).toContain('Schlüsselwort');
    expect(trefferStelle('kurz', 'x')).toBe('kurz');
  });
});

async function kopf(d: Awaited<ReturnType<typeof testDorf>>) {
  await passwortSetzen(d.db, d.uhr, 'e263-Passwort-sehr-lang');
  const r = await d.app.inject({ method: 'POST', url: '/api/anmeldung', headers: { origin: ORIGIN }, payload: { passwort: 'e263-Passwort-sehr-lang' } });
  return { origin: ORIGIN, cookie: cookieAus(r.headers['set-cookie']) };
}
