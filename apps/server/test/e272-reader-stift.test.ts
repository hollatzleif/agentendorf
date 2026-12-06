import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { cookieAus, ORIGIN, testDorf } from './hilfen.js';
import { passwortSetzen } from '../src/auth/passwort.js';
import type { RechenraumKlient } from '../src/agenten/rechenraum.js';

/** E272: Reader mit dem Stift – Kennung je Anmerkung, „entfernen“, automatisches Speichern gebündelt (eine Archivkopie, ein Rückgängig je 15 min) */
async function aufbau() {
  const d = await testDorf();
  await passwortSetzen(d.db, d.uhr, 'e272-Passwort-sehr-lang');
  const r = await d.app.inject({ method: 'POST', url: '/api/anmeldung', headers: { origin: ORIGIN }, payload: { passwort: 'e272-Passwort-sehr-lang' } });
  const h = { origin: ORIGIN, cookie: cookieAus(r.headers['set-cookie']) };
  const w = d.vault.wurzel;
  fs.writeFileSync(path.join(w, 'Bibliothek/blatt.pdf'), Buffer.from('%PDF-1.4 alt\n'));
  const auftraege: Record<string, unknown>[] = [];
  const raeume = new Map<string, Map<string, Buffer>>();
  const raum = (id: string) => raeume.get(id) ?? (raeume.set(id, new Map()), raeume.get(id)!);
  d.agenten.rechenraum = {
    async schreiben(id: string, p: string, inhalt: Buffer) {
      raum(id).set(p, inhalt);
    },
    async lesen(id: string, p: string) {
      return raum(id).get(p)!;
    },
    async aufraeumen(id: string) {
      raeume.delete(id);
    },
    async werkzeug(id: string, a: Record<string, unknown>) {
      auftraege.push(a);
      const ein = raum(id).get((a.eingaben as string[])[0]!)!;
      raum(id).set(a.name as string, Buffer.concat([ein, Buffer.from(`%n${auftraege.length}\n`)]));
      return { ok: true, text: 'Geändert', dateien: [a.name as string], sekunden: 0.1 };
    },
  } as unknown as RechenraumKlient;
  const post = (payload: unknown) => d.app.inject({ method: 'POST', url: '/api/reader/aendern', headers: h, payload: payload as object });
  const version = async () => (await d.app.inject({ url: '/api/reader/info?pfad=Bibliothek/blatt.pdf', headers: h })).json().version as string;
  const archive = () => (fs.existsSync(path.join(w, 'Bibliothek/archiv/aenderungen')) ? fs.readdirSync(path.join(w, 'Bibliothek/archiv/aenderungen')) : []);
  const eintraege = () => d.agenten.rueckgaengig.liste().filter((x) => x.titel.includes('blatt.pdf'));
  return { d, post, version, archive, eintraege, auftraege, w };
}

const strich = (id: string) => ({ art: 'freihand', seite: 1, pfade: [[[10, 10], [50, 60]]], farbe: '#1c1c1e', breite: 2, id });

describe('Reader mit Stift (E272)', () => {
  it('Kennung und „entfernen“ gehen an den Rechenraum; ungültige Kennungen werden abgelehnt', async () => {
    const { post, version, auftraege } = await aufbau();
    const r = await post({ pfad: 'Bibliothek/blatt.pdf', basisVersion: await version(), operationen: [strich('s-1'), { art: 'notiz', seite: 1, punkt: [5, 5], text: 'Hi', id: 'n-1' }] });
    expect(r.statusCode, r.body).toBe(200);
    expect(auftraege[0]).toMatchObject({ operationen: [{ id: 's-1' }, { id: 'n-1' }] });
    const r2 = await post({ pfad: 'Bibliothek/blatt.pdf', basisVersion: r.json().version, operationen: [{ art: 'entfernen', seite: 1, id: 's-1' }] });
    expect(r2.statusCode, r2.body).toBe(200);
    expect(auftraege[1]).toMatchObject({ operationen: [{ art: 'entfernen', seite: 1, id: 's-1' }] });
    for (const id of ['', 'a b', 'x'.repeat(65), '../x']) expect((await post({ pfad: 'Bibliothek/blatt.pdf', operationen: [strich(id)] })).statusCode).toBe(400);
    expect((await post({ pfad: 'Bibliothek/blatt.pdf', operationen: [{ art: 'entfernen', seite: 1 }] })).statusCode).toBe(400);
  });

  it('mehrmals speichern innerhalb von 15 min: eine Archivkopie (Stand vorher), ein Rückgängig-Eintrag mit der neuesten Version', async () => {
    const { d, post, version, archive, eintraege, w } = await aufbau();
    const vorher = fs.readFileSync(path.join(w, 'Bibliothek/blatt.pdf'));
    let v = await version();
    for (let i = 0; i < 3; i++) {
      d.uhr.vor(60_000);
      const r = await post({ pfad: 'Bibliothek/blatt.pdf', basisVersion: v, operationen: [strich(`s-${i}`)] });
      expect(r.statusCode, r.body).toBe(200);
      v = r.json().version;
    }
    expect(archive()).toHaveLength(1);
    expect(fs.readFileSync(path.join(w, 'Bibliothek/archiv/aenderungen', archive()[0]!))).toEqual(vorher);
    expect(eintraege()).toHaveLength(1);
    expect(eintraege()[0]!.titel).toContain('3 Änderungen');
    // Rückgängig nimmt alles zurück (die Version im Eintrag ist die neueste – sonst schlüge es fehl)
    const z = await d.agenten.rueckgaengig.zuruecknehmen(eintraege()[0]!.id);
    expect(z.status).toBe('zurueckgenommen');
    expect(fs.readFileSync(path.join(w, 'Bibliothek/blatt.pdf'))).toEqual(vorher);
  });

  it('nach 15 min Pause, nach Zurücknehmen oder bei fremder Änderung: neuer Eintrag mit eigener Archivkopie', async () => {
    const { d, post, version, archive, eintraege, w } = await aufbau();
    let r = await post({ pfad: 'Bibliothek/blatt.pdf', basisVersion: await version(), operationen: [strich('a')] });
    d.uhr.vor(16 * 60_000);
    r = await post({ pfad: 'Bibliothek/blatt.pdf', basisVersion: r.json().version, operationen: [strich('b')] });
    expect(archive()).toHaveLength(2);
    expect(eintraege()).toHaveLength(2);
    // zurückgenommen → das nächste Speichern bündelt nicht in den toten Eintrag
    await d.agenten.rueckgaengig.zuruecknehmen(eintraege()[0]!.id);
    d.uhr.vor(60_000);
    r = await post({ pfad: 'Bibliothek/blatt.pdf', basisVersion: await version(), operationen: [strich('c')] });
    expect(r.statusCode, r.body).toBe(200);
    expect(eintraege().filter((x) => x.status === 'offen')).toHaveLength(2);
    expect(archive()).toHaveLength(3);
    // jemand anders (Obsidian) ändert die Datei → neuer Eintrag, damit sein Stand nicht verloren geht
    fs.writeFileSync(path.join(w, 'Bibliothek/blatt.pdf'), Buffer.from('%PDF-1.4 fremd\n'));
    d.uhr.vor(60_000);
    r = await post({ pfad: 'Bibliothek/blatt.pdf', basisVersion: await version(), operationen: [strich('d')] });
    expect(r.statusCode, r.body).toBe(200);
    expect(archive()).toHaveLength(4);
  });
});
