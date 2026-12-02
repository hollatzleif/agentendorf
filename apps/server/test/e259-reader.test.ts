import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { cookieAus, ORIGIN, testDorf } from './hilfen.js';
import { passwortSetzen } from '../src/auth/passwort.js';
import { versionVon } from '../src/vault/dienst.js';
import type { RechenraumKlient } from '../src/agenten/rechenraum.js';

/** E259: Reader – Info, Ändern über den (nachgebauten) Rechenraum, Textdateien direkt, basisVersion, Archiv, Rückgängig */
async function aufbau(mitRaum = true) {
  const d = await testDorf();
  await passwortSetzen(d.db, d.uhr, 'e259-Passwort-sehr-lang');
  const r = await d.app.inject({ method: 'POST', url: '/api/anmeldung', headers: { origin: ORIGIN }, payload: { passwort: 'e259-Passwort-sehr-lang' } });
  const h = { origin: ORIGIN, cookie: cookieAus(r.headers['set-cookie']) };
  const w = d.vault.wurzel;
  fs.writeFileSync(path.join(w, 'Bibliothek/skript.md'), '# Skript\n\nDie Abgabe ist am Montag.\nMontag oder Dienstag?');
  fs.writeFileSync(path.join(w, 'Bibliothek/blatt.pdf'), Buffer.from('%PDF-1.4 alt\n'));
  fs.writeFileSync(path.join(w, 'Bibliothek/bericht.docx'), Buffer.from('PK\u0003\u0004 alt'));
  const auftraege: Record<string, unknown>[] = [];
  const raeume = new Map<string, Map<string, Buffer>>();
  const raum = (id: string) => raeume.get(id) ?? (raeume.set(id, new Map()), raeume.get(id)!);
  const fake = {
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
      raum(id).set(a.name as string, Buffer.concat([ein, Buffer.from(`%geaendert ${(a.operationen as unknown[]).length}\n`)]));
      return { ok: true, text: 'Geändert\nHinweis: Ersatzschrift statt „Calibri“.', dateien: [a.name as string], sekunden: 0.1 };
    },
  } as unknown as RechenraumKlient;
  if (mitRaum) d.agenten.rechenraum = fake;
  const post = (url: string, payload: unknown) => d.app.inject({ method: 'POST', url, headers: h, payload: payload as object });
  const info = async (p: string) => (await d.app.inject({ url: `/api/reader/info?pfad=${encodeURIComponent(p)}`, headers: h })).json();
  return { d, h, post, info, auftraege, w };
}

describe('Reader (E259)', () => {
  it('Info: Art, Version, änderbar nur mit Rechenraum (PDF/Word) – Text immer', async () => {
    const ohne = await aufbau(false);
    expect(await ohne.info('Bibliothek/blatt.pdf')).toMatchObject({ art: 'pdf', aenderbar: false, rechenraum: false });
    expect(await ohne.info('Bibliothek/skript.md')).toMatchObject({ art: 'text', aenderbar: true });
    const mit = await aufbau();
    const i = await mit.info('Bibliothek/blatt.pdf');
    expect(i).toMatchObject({ art: 'pdf', aenderbar: true, rechenraum: true });
    expect(i.version).toBe(versionVon(fs.readFileSync(path.join(mit.w, 'Bibliothek/blatt.pdf'))));
    expect(await mit.info('Bibliothek/bericht.docx')).toMatchObject({ art: 'docx', aenderbar: true });
    expect((await mit.d.app.inject({ url: '/api/reader/info?pfad=Gibt/es/nicht.pdf', headers: mit.h })).statusCode).toBe(404);
    expect((await mit.d.app.inject({ url: '/api/reader/info?pfad=Bibliothek/skript.md' })).statusCode).toBe(401);
  });

  it('PDF: Auftrag an den Rechenraum, neue Fassung, Archiv, Hinweise, basisVersion, Rückgängig binärsicher', async () => {
    const { d, post, info, auftraege, w } = await aufbau();
    const alt = fs.readFileSync(path.join(w, 'Bibliothek/blatt.pdf'));
    const v = (await info('Bibliothek/blatt.pdf')).version;
    const ops = [
      { art: 'markieren', seite: 1, rechtecke: [[72, 750, 300, 770]], farbe: '#ffd400' },
      { art: 'text_ersetzen', seite: 1, alt: 'Montag', neu: 'Dienstag', rechteck: [70, 740, 320, 780] },
    ];
    const r = await post('/api/reader/aendern', { pfad: 'Bibliothek/blatt.pdf', basisVersion: v, operationen: ops });
    expect(r.statusCode, r.body).toBe(200);
    const j = r.json();
    expect(auftraege[0]).toMatchObject({ art: 'pdf_aendern', operationen: ops, namen: ['blatt.pdf'] });
    expect(j.hinweise).toEqual(['Ersatzschrift statt „Calibri“.']);
    expect(j.archiv).toMatch(/^Bibliothek\/archiv\/aenderungen\/.+_blatt\.pdf$/);
    expect(fs.readFileSync(path.join(w, j.archiv))).toEqual(alt);
    expect(fs.readFileSync(path.join(w, 'Bibliothek/blatt.pdf')).toString('latin1')).toContain('%geaendert 2');
    // alte Version → 409, nichts geändert
    const r2 = await post('/api/reader/aendern', { pfad: 'Bibliothek/blatt.pdf', basisVersion: v, operationen: [{ art: 'drehen', seite: 1, grad: 90 }] });
    expect(r2.statusCode).toBe(409);
    expect(auftraege).toHaveLength(1);
    // Rückgängig: alte Bytes zurück
    const eintrag = d.agenten.rueckgaengig.liste().find((x) => x.titel.includes('blatt.pdf'))!;
    expect(eintrag.titel).toContain('Leif hat blatt.pdf geändert (2 Änderungen)');
    await d.agenten.rueckgaengig.zuruecknehmen(eintrag.id);
    expect(fs.readFileSync(path.join(w, 'Bibliothek/blatt.pdf'))).toEqual(alt);
  });

  it('Word: nur Text ersetzen; ungültige Operationen abgelehnt', async () => {
    const { post, auftraege } = await aufbau();
    expect((await post('/api/reader/aendern', { pfad: 'Bibliothek/bericht.docx', operationen: [{ art: 'drehen', seite: 1, grad: 90 }] })).statusCode).toBe(400);
    expect((await post('/api/reader/aendern', { pfad: 'Bibliothek/bericht.docx', operationen: [{ art: 'text_ersetzen', alt: 'a', neu: 'b' }] })).statusCode).toBe(200);
    expect(auftraege[0]).toMatchObject({ art: 'docx_aendern' });
    expect((await post('/api/reader/aendern', { pfad: 'Bibliothek/blatt.pdf', operationen: [{ art: 'drehen', seite: 1, grad: 45 }] })).statusCode).toBe(400);
    expect((await post('/api/reader/aendern', { pfad: 'Bibliothek/blatt.pdf', operationen: [] })).statusCode).toBe(400);
  });

  it('ohne Rechenraum: PDF ändern → 503, Textdateien gehen trotzdem (genau einmal, sonst 409), Rückgängig', async () => {
    const { d, post, w } = await aufbau(false);
    expect((await post('/api/reader/aendern', { pfad: 'Bibliothek/blatt.pdf', operationen: [{ art: 'drehen', seite: 1, grad: 90 }] })).statusCode).toBe(503);
    // „Montag“ kommt zweimal vor
    const zwei = await post('/api/reader/aendern', { pfad: 'Bibliothek/skript.md', operationen: [{ art: 'text_ersetzen', alt: 'Montag', neu: 'Dienstag' }] });
    expect(zwei.statusCode).toBe(409);
    expect(zwei.json().fehler ?? zwei.body).toContain('2×');
    expect((await post('/api/reader/aendern', { pfad: 'Bibliothek/skript.md', operationen: [{ art: 'text_ersetzen', alt: 'Freitag', neu: 'x' }] })).statusCode).toBe(409);
    expect((await post('/api/reader/aendern', { pfad: 'Bibliothek/skript.md', operationen: [{ art: 'markieren', seite: 1, rechtecke: [[0, 0, 1, 1]] }] })).statusCode).toBe(400);
    const ok = await post('/api/reader/aendern', { pfad: 'Bibliothek/skript.md', operationen: [{ art: 'text_ersetzen', alt: 'am Montag', neu: 'am $&Dienstag' }] });
    expect(ok.statusCode).toBe(200);
    // $& wird nicht als Ersetzungsmuster gelesen
    expect(fs.readFileSync(path.join(w, 'Bibliothek/skript.md'), 'utf8')).toBe('# Skript\n\nDie Abgabe ist am $&Dienstag.\nMontag oder Dienstag?');
    const e = d.agenten.rueckgaengig.liste().find((x) => x.titel.includes('skript.md'))!;
    await d.agenten.rueckgaengig.zuruecknehmen(e.id);
    expect(fs.readFileSync(path.join(w, 'Bibliothek/skript.md'), 'utf8')).toContain('am Montag.');
  });
});
