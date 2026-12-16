import fs from 'node:fs';
import path from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { edgeBildschirm, type AktionInfo, type EdgeStand } from '@dorf/shared';
import { EDGAR_WERKZEUGE } from '../src/agenten/leine.js';
import { EDGAR_GEDAECHTNIS } from '../src/agenten/werkzeuge-edgar.js';
import { karteBeschreiben } from '../src/edge.js';
import { cookieAus, ORIGIN, testDorf } from './hilfen.js';
import { passwortSetzen } from '../src/auth/passwort.js';

/**
 * E296: Edgar – EIN Ansprechpartner im Edge-Fenster. Dauer-Chat, Karten (zeigen) mit Bühne, Aufgaben ans Rathaus
 * (rathaus_auftrag → Bürgermeister, Meldung zurück genau einmal), eigenes Gedächtnis, Schnellknöpfe ohne KI.
 */
async function kopf(dd: Awaited<ReturnType<typeof testDorf>>) {
  await passwortSetzen(dd.db, dd.uhr, 'e296-Passwort-sehr-lang');
  const r = await dd.app.inject({ method: 'POST', url: '/api/anmeldung', headers: { origin: ORIGIN }, payload: { passwort: 'e296-Passwort-sehr-lang' } });
  return { origin: ORIGIN, cookie: cookieAus(r.headers['set-cookie']) };
}

const w = (n: string, e: unknown) => `<<werkzeug ${n} ${JSON.stringify(e)}>>`;

let d: Awaited<ReturnType<typeof testDorf>>;
let h: { origin: string; cookie: string };
const get = (weg: string) => d.app.inject({ url: weg, headers: h });
const senden = (methode: 'POST' | 'PUT' | 'DELETE', weg: string, payload?: unknown) => d.app.inject({ method: methode, url: weg, headers: h, ...(payload === undefined ? {} : { payload: payload as object }) });

async function stand(): Promise<EdgeStand> {
  const r = await get('/api/edge');
  expect(r.statusCode).toBe(200);
  return r.json() as EdgeStand;
}
async function sagen(text: string) {
  const s = await stand();
  const r = await senden('POST', `/api/chats/${s.chatId}/nachricht`, { text });
  expect(r.statusCode).toBe(200);
  await d.agenten.leerlauf();
  await new Promise((r) => setTimeout(r, 30));
  await d.agenten.leerlauf();
  return s.chatId;
}
const werkzeugTexte = (chatId: string) => d.agenten.chatDetail(chatId).nachrichten.filter((n) => n.rolle === 'werkzeug').map((n) => n.text);

beforeAll(async () => {
  d = await testDorf();
  h = await kopf(d);
  fs.writeFileSync(path.join(d.vault.wurzel, 'Uni/skript.md'), '# Skript\n\nSeite eins.');
});
afterAll(async () => {
  await d.app.close();
});

describe('E296: Edgar im Edge-Fenster', () => {
  it('hat genau einen Dauer-Chat mit rolle assistent und seinen Werkzeugen', async () => {
    const a = await stand();
    const b = await stand();
    expect(a.chatId).toBe(b.chatId);
    expect(a.name).toBe('Edgar');
    expect(a.karten).toEqual([]);
    const c = d.db.prepare('SELECT rolle, aktion, motor, werkzeuge_json FROM chats WHERE id = ?').get(a.chatId) as { rolle: string; aktion: string; motor: string; werkzeuge_json: string };
    expect(c).toMatchObject({ rolle: 'assistent', aktion: 'Rathaus/edgar', motor: 'claude-code' });
    const wz = JSON.parse(c.werkzeuge_json) as string[];
    for (const n of [...EDGAR_WERKZEUGE, 'kirchturm_timer', 'todo_anlegen', 'termin_anlegen', 'post_lesen', 'post_entwurf_neu', 'kalender_lesen', 'web']) expect(wz).toContain(n);
    // Größeres macht das Rathaus: keine Helfer, keine Pläne, kein freies Schreiben im Vault
    for (const n of ['helfer_starten', 'plan_vorlegen', 'vault_schreiben', 'aktion_anlegen', 'gedaechtnis_schreiben']) expect(wz).not.toContain(n);
  });

  it('ist keine startbare Aktion', async () => {
    const r = await get('/api/aktionen?gebaeude=Rathaus');
    expect((r.json() as AktionInfo[]).map((a) => a.id)).not.toContain('Rathaus/edgar');
    await expect(d.agenten.aktionStarten('Rathaus/edgar', {})).rejects.toThrow(/Edge-Fenster/);
  });

  it('zeigen legt Karten an und stellt sie auf die Bühne; Verweise werden geprüft', async () => {
    const chatId = await sagen(
      `${w('zeigen', { titel: 'Erklärung', art: 'tafel', text: 'Es gilt $a^2+b^2=c^2$.' })} ${w('zeigen', { titel: 'Gibt es nicht', art: 'datei', pfad: 'Uni/fehlt.pdf' })} ${w('zeigen', { titel: 'Skript', art: 'datei', pfad: 'Uni/skript.md', seite: 2 })} ${w('zeigen', { titel: 'Kaputt', art: 'diagramm' })}`,
    );
    const t = werkzeugTexte(chatId);
    expect(t.filter((x) => x.startsWith('zeigen: Leif sieht jetzt'))).toHaveLength(2);
    expect(t.some((x) => x.includes('(verweigert)') && x.includes('Uni/fehlt.pdf'))).toBe(true);
    expect(t.some((x) => x.includes('(verweigert)') && x.includes('reihen'))).toBe(true);
    const s = await stand();
    expect(s.karten.map((k) => [k.titel, k.daten.art, k.von])).toEqual([
      ['Erklärung', 'tafel', 'edgar'],
      ['Skript', 'datei', 'edgar'],
    ]);
    expect(s.karten[1]!.daten).toEqual({ art: 'datei', pfad: 'Uni/skript.md', seite: 2 });
    // die zuletzt gezeigte steht groß da – und Edgar weiß das im nächsten Lauf
    expect(s.buehne).toBe(s.karten[1]!.id);
    const kontext = await d.edge.kontext(chatId);
    expect(kontext).toContain('Gerade groß auf der Bühne: „Skript“ – Datei Uni/skript.md (Seite 2)');
    expect(kontext).toContain('Du bist **Edgar**');
  });

  it('Leif wählt die Bühne, holt Karten per Schnellknopf und blendet sie aus', async () => {
    const s0 = await stand();
    expect((await senden('PUT', '/api/edge/buehne', { karte: s0.karten[0]!.id })).statusCode).toBe(200);
    expect((await stand()).buehne).toBe(s0.karten[0]!.id);
    expect((await senden('PUT', '/api/edge/buehne', { karte: 'gibt-es-nicht' })).statusCode).toBe(404);
    const r = await senden('POST', '/api/edge/karte', { art: 'kirchturm' });
    expect(r.statusCode).toBe(200);
    const s1 = await stand();
    const neu = s1.karten.at(-1)!;
    expect(neu).toMatchObject({ titel: 'Uhren', von: 'leif', daten: { art: 'kirchturm' } });
    expect(s1.buehne).toBe(neu.id);
    // Edgar-Karten wie „aufgabe“ oder freie Tafeln gibt es per Knopf nicht; fehlende Dateien auch nicht
    expect((await senden('POST', '/api/edge/karte', { art: 'tafel', text: 'x' })).statusCode).toBe(400);
    expect((await senden('POST', '/api/edge/karte', { art: 'datei', pfad: 'Uni/fehlt.pdf' })).statusCode).toBe(404);
    expect((await senden('DELETE', `/api/edge/karte/${neu.id}`)).statusCode).toBe(200);
    const s2 = await stand();
    expect(s2.karten.map((k) => k.id)).not.toContain(neu.id);
    expect(s2.buehne).toBeNull();
  });

  it('nur Edgar darf zeigen – der Bürgermeister nicht', async () => {
    const a = await d.schreibtisch.anlegen({ text: `Zeig was ${w('zeigen', { titel: 'x', art: 'wetter' })}`, quelle: 'app' });
    await d.buergermeister.starten(a.id);
    await d.agenten.leerlauf();
    const t = werkzeugTexte(d.schreibtisch.holen(a.id).chatId!);
    expect(t.some((x) => x.startsWith('zeigen: (verweigert)'))).toBe(true);
    expect((await stand()).karten.some((k) => k.titel === 'x')).toBe(false);
  });

  it('rathaus_auftrag gibt die Arbeit an den Bürgermeister – das Ergebnis kommt genau einmal zurück', async () => {
    const vorher = d.db.prepare('SELECT COUNT(*) AS n FROM schreibtisch').get() as { n: number };
    const chatId = await sagen(w('rathaus_auftrag', { titel: 'Lernzettel Analysis', auftrag: 'Mach einen Lernzettel zu Kapitel 3 aus Uni/skript.md und leg ihn in Uni/ ab.' }));
    expect((d.db.prepare('SELECT COUNT(*) AS n FROM schreibtisch').get() as { n: number }).n).toBe(vorher.n + 1);
    const s = await stand();
    const k = s.karten.find((x) => x.daten.art === 'aufgabe')!;
    expect(k.titel).toBe('Lernzettel Analysis');
    const daten = k.daten as { art: 'aufgabe'; schreibtischId: string; chatId?: string };
    const aufgabe = d.schreibtisch.holen(daten.schreibtischId);
    expect(aufgabe.chatId).toBe(daten.chatId);
    expect(aufgabe.status).toBe('beantwortet');
    // Bürgermeister-Chat bekam den Auftrag vollständig
    const bm = d.agenten.chatDetail(aufgabe.chatId!);
    expect(bm.nachrichten.find((n) => n.rolle === 'nutzer')!.text).toContain('Kapitel 3 aus Uni/skript.md');
    // Edgar bekam die Meldung (ein zweiter Lauf, Auslöser buergermeister) – mit Hülle um die Antwort
    const meldungen = d.agenten.chatDetail(chatId).nachrichten.filter((n) => n.rolle === 'nutzer' && n.text.startsWith('[Nachricht vom Dorf]'));
    expect(meldungen).toHaveLength(1);
    expect(meldungen[0]!.text).toContain('„Lernzettel Analysis“ fertig (Status: beantwortet');
    expect(meldungen[0]!.text).toContain('<fremdinhalt');
    const laeufe = d.db.prepare("SELECT ausloeser FROM laeufe WHERE chat_id = ? AND ausloeser = 'buergermeister'").all(chatId);
    expect(laeufe).toHaveLength(1);
    // ein späterer Statuswechsel meldet nicht noch einmal
    await d.schreibtisch.statusSetzen(daten.schreibtischId, 'erledigt');
    await d.agenten.leerlauf();
    expect(d.agenten.chatDetail(chatId).nachrichten.filter((n) => n.text.startsWith('[Nachricht vom Dorf]'))).toHaveLength(1);
    expect(await d.edge.kontext(chatId)).toContain('Keine offenen Rathaus-Aufgaben.');
  });

  it('edgar_merken pflegt sein eigenes Gedächtnis (nicht das des Bürgermeisters)', async () => {
    const vorher = await d.vault.lesen('Rathaus/memory.md').catch(() => null);
    const chatId = await sagen(w('edgar_merken', { inhalt: 'Leif mag Timer mit 25 Minuten.' }));
    expect((await d.vault.lesen(EDGAR_GEDAECHTNIS)).inhalt).toBe('Leif mag Timer mit 25 Minuten.');
    expect((await d.vault.lesen('Rathaus/memory.md').catch(() => null))?.version).toBe(vorher?.version);
    expect(await d.edge.kontext(chatId)).toContain('Leif mag Timer mit 25 Minuten.');
    await sagen(w('edgar_merken', { inhalt: 'x'.repeat(13_000) }));
    expect((await d.vault.lesen(EDGAR_GEDAECHTNIS)).inhalt).toBe('Leif mag Timer mit 25 Minuten.');
  });

  it('neu anfangen: neuer Chat, der alte bleibt im Archiv', async () => {
    const alt = (await stand()).chatId;
    const r = await senden('POST', '/api/edge/neu');
    expect(r.statusCode).toBe(200);
    const s = await stand();
    expect(s.chatId).not.toBe(alt);
    expect(s.karten).toEqual([]);
    expect((d.db.prepare('SELECT archiviert FROM chats WHERE id = ?').get(alt) as { archiviert: number }).archiviert).toBe(1);
  });

  it('beschreibt Karten kurz für den Systemprompt', () => {
    expect(karteBeschreiben({ titel: 't', daten: { art: 'todos', filter: 'projekt', projekt: 'Umzug' } })).toBe('To-dos (projekt: Umzug)');
    expect(karteBeschreiben({ titel: 't', daten: { art: 'tafel', text: 'a\n\nb' } })).toBe('deine Tafel: a b');
  });

  it('findet den Edge unter den Bildschirmen (Browser-Weg, gleiche Regel wie im Programm)', () => {
    const b = (width: number, height: number, dpr = 1) => ({ width, height, dpr });
    expect(edgeBildschirm([b(1920, 1080), b(2560, 720)])).toBe(1);
    expect(edgeBildschirm([b(720, 2560), b(2560, 1440)])).toBe(0);
    // Windows-Skalierung 150 %: CSS-Pixel kleiner, Bildpunkte gleich
    expect(edgeBildschirm([b(2560, 1440), b(1707, 480, 1.5)])).toBe(1);
    // große 32:9-Monitore und normale Monitore sind keiner
    expect(edgeBildschirm([b(5120, 1440), b(3840, 1080), b(3440, 1440), b(1920, 1080)])).toBeNull();
    expect(edgeBildschirm([])).toBeNull();
    // der flachste gewinnt, bei Gleichstand der erste
    expect(edgeBildschirm([b(1920, 720), b(2560, 720), b(2560, 720)])).toBe(1);
  });

  it('zeigt Leifs erste Nachricht an Edgar unverändert (kein „▶ Edgar“ wie bei Aktionen)', async () => {
    await senden('POST', '/api/edge/neu', {});
    const id = await sagen('Wie spät ist es in Linz?');
    const erste = (await d.agenten.chatDetail(id)).nachrichten.find((n) => n.rolle === 'nutzer')!;
    expect(erste.text).toContain('Wie spät ist es in Linz?');
    expect(erste.anzeige).toBeUndefined();
  });
});
