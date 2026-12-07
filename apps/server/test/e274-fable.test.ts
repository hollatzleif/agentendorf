import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { testDorf } from './hilfen.js';
import { fableEntfernen, stufenLaden, MODELLE_PFAD } from '../src/agenten/modelle.js';
import { fehlerErklaeren, modellLimit } from '../src/agenten/motor-claude-code.js';
import { migrieren } from '../src/db.js';

// Wortlaut aus Leifs Chat „Kursübersicht: mathe-3“ (07.12.)
const ECHT =
  "You've hit your org's monthly spend limit · ask your admin to raise it at https://claude.ai/admin-settings/usage · your Fable limit resets Dec 8, 6pm (Europe/Vienna). Switch to another model to continue.";

const FABLE_MODELLE = `---
stufen:
  klein:
    modell: claude-sonnet-5-5
    aufwand: medium
  mittel:
    modell: claude-opus-5-5
    aufwand: high
  gross:
    modell: claude-fable-5-2
    aufwand: max
---
Leifs eigene Notiz bleibt.
`;

async function dorfMitAktion(stufe: string, motor = 'claude-code', kopf = '') {
  const d = await testDorf();
  fs.writeFileSync(
    path.join(d.vault.wurzel, 'Uni/aktionen/gross.md'),
    `---\nname: Gross\nmotor: ${motor}\nstufe: ${stufe}\n${kopf}eingaben:\n  - name: auftrag\n    typ: langtext\n---\n{auftrag}`,
  );
  return d;
}

describe('E274: Fable nirgends mehr', () => {
  it('Vorlage und Standard: groß = Opus mit mehr Aufwand; beim Start gemerkt, ohne Fable nichts umgestellt', async () => {
    const d = await testDorf();
    const k = await stufenLaden(d.vault);
    expect(k.fehler).toBeUndefined();
    expect(k.stufen.gross).toEqual({ modell: 'claude-opus-5-5', aufwand: 'xhigh' });
    const merker = d.db.prepare("SELECT wert FROM dorf_stand WHERE schluessel = 'fable_raus_e274'").get() as { wert: string };
    expect(JSON.parse(merker.wert).umgestellt).toEqual([]);
  });

  it('Leifs geänderte modelle.md: Fable → Opus, sein Aufwand und Text bleiben; ein zweites Mal ändert nichts', async () => {
    const d = await testDorf();
    fs.writeFileSync(path.join(d.vault.wurzel, MODELLE_PFAD), FABLE_MODELLE);
    expect(await fableEntfernen(d.vault)).toEqual(['gross']);
    const k = await stufenLaden(d.vault);
    expect(k.stufen.gross).toEqual({ modell: 'claude-opus-5-5', aufwand: 'max' });
    expect(k.stufen.klein.modell).toBe('claude-sonnet-5-5');
    const inhalt = (await d.vault.lesen(MODELLE_PFAD)).inhalt;
    expect(inhalt).toContain('Leifs eigene Notiz bleibt.');
    expect(inhalt).not.toContain('fable');
    const version = (await d.vault.lesen(MODELLE_PFAD)).version;
    expect(await fableEntfernen(d.vault)).toEqual([]);
    expect((await d.vault.lesen(MODELLE_PFAD)).version).toBe(version);
  });

  it('beim Start: einmal umstellen (auch eine geänderte Datei), danach darf Leif Fable bewusst zurückholen; unveränderte E218-Vorlage wird ersetzt', async () => {
    const { dorfStarten } = await import('../src/dorf.js');
    const d = await testDorf();
    d.db.prepare("DELETE FROM dorf_stand WHERE schluessel = 'fable_raus_e274'").run();
    fs.writeFileSync(path.join(d.vault.wurzel, MODELLE_PFAD), FABLE_MODELLE);
    await d.app.close();
    const d2 = await dorfStarten(d.konfig, { beobachten: false });
    expect((await stufenLaden(d2.vault)).stufen.gross).toEqual({ modell: 'claude-opus-5-5', aufwand: 'max' });
    fs.writeFileSync(path.join(d2.vault.wurzel, MODELLE_PFAD), FABLE_MODELLE);
    await d2.app.close();
    const d3 = await dorfStarten(d.konfig, { beobachten: false });
    expect((await stufenLaden(d3.vault)).stufen.gross.modell).toBe('claude-fable-5-2');
    await d3.app.close();

    const e = await testDorf();
    const alt = fs.readFileSync(path.join(import.meta.dirname, 'vorlagen-alt', 'modelle-2.md'), 'utf8');
    await e.vault.schreiben(MODELLE_PFAD, alt);
    await e.app.close();
    const e2 = await dorfStarten(e.konfig, { beobachten: false });
    expect((await e2.vault.lesen(MODELLE_PFAD)).inhalt).toBe(fs.readFileSync(path.join(import.meta.dirname, '../../../vault-vorlage', MODELLE_PFAD), 'utf8'));
    await e2.app.close();
  });

  it('Migration: bestehende Chats mit Fable laufen danach mit Opus', async () => {
    const d = await dorfMitAktion('gross');
    const { chatId } = await d.agenten.aktionStarten('Uni/gross', { auftrag: 'hallo' });
    await d.agenten.leerlauf();
    d.db.prepare("UPDATE chats SET modell = 'claude-fable-5-2' WHERE id = ?").run(chatId);
    d.db.exec('ALTER TABLE laeufe DROP COLUMN ausweich_von');
    d.db.pragma('user_version = 30');
    migrieren(d.db);
    expect((d.db.prepare('SELECT modell FROM chats WHERE id = ?').get(chatId) as { modell: string }).modell).toBe('claude-opus-5-5');
  });
});

describe('E274: Modell-Limit erkennen und erklären', () => {
  it('echter Wortlaut → deutscher Text ohne „success:“, mit Zeitpunkt', () => {
    expect(modellLimit(ECHT)).toEqual({ name: 'Fable', zurueck: 'Dec 8, 6pm (Europe/Vienna)' });
    expect(fehlerErklaeren(`success: ${ECHT}`)).toBe('Limit für Fable erreicht (wieder frei: Dec 8, 6pm (Europe/Vienna)).');
  });

  it('allgemeines Abo-Limit ist KEIN Modell-Limit (eine kleinere Stufe hilft dort nicht)', () => {
    expect(modellLimit("You've hit your usage limit · resets 5pm (Europe/Vienna)")).toBeNull();
    expect(fehlerErklaeren('Claude AI usage limit reached|1765000000')).toMatch(/Abo-Nutzungsgrenze/);
  });
});

describe('E274: eine Stufe tiefer weitermachen', () => {
  it('Limit bei Opus (groß) → Ersatzlauf mit Sonnet (mittel ist dasselbe Modell), Hinweis, Ablage wandert mit', async () => {
    const d = await dorfMitAktion('gross', 'claude-code', 'ablage: Uni/00_Gross.html\n');
    const { chatId } = await d.agenten.aktionStarten('Uni/gross', { auftrag: '[limit claude-opus] [schreibe Uni/00_Gross.html]' });
    await d.agenten.leerlauf();
    const c = d.agenten.chatDetail(chatId);
    expect(c.laeufe.map((l) => [l.status, l.modell])).toEqual([
      ['fehler', 'claude-opus-5-5'],
      ['fertig', 'claude-sonnet-5-5'],
    ]);
    const hinweise = c.nachrichten.filter((n) => n.rolle === 'hinweis').map((n) => n.text);
    expect(hinweise[0]).toBe('⚠️ Limit für Fable erreicht (wieder frei: Dec 8, 6pm (Europe/Vienna)). – mache mit claude-sonnet-5-5 weiter.');
    expect(hinweise.some((h) => h.startsWith('Fehler:'))).toBe(false);
    expect(hinweise.at(-1)).toMatch(/^Ablage: /);
    const zeilen = d.db.prepare('SELECT ausweich_von FROM laeufe WHERE chat_id = ? ORDER BY nummer').all(chatId) as { ausweich_von: string | null }[];
    expect(zeilen[0]!.ausweich_von).toBeNull();
    expect(zeilen[1]!.ausweich_von).toBe(c.laeufe[0]!.id);
    expect((d.db.prepare('SELECT stufe, modell FROM chats WHERE id = ?').get(chatId) as object)).toEqual({ stufe: 'klein', modell: 'claude-sonnet-5-5' });
  });

  it('Limit auch beim Ersatzlauf → kein dritter Lauf; klein hat keine Stufe darunter; Codehaus weicht nie aus', async () => {
    const d = await dorfMitAktion('gross');
    const a = await d.agenten.aktionStarten('Uni/gross', { auftrag: '[limit]' });
    await d.agenten.leerlauf();
    expect(d.agenten.chatDetail(a.chatId).laeufe.map((l) => l.status)).toEqual(['fehler', 'fehler']);

    fs.writeFileSync(path.join(d.vault.wurzel, 'Uni/aktionen/klein.md'), '---\nname: Klein\nmotor: claude-code\nstufe: klein\n---\n[limit]');
    const b = await d.agenten.aktionStarten('Uni/klein', {});
    await d.agenten.leerlauf();
    const cb = d.agenten.chatDetail(b.chatId);
    expect(cb.laeufe.map((l) => l.status)).toEqual(['fehler']);
    expect(cb.nachrichten.filter((n) => n.rolle === 'hinweis').map((n) => n.text)).toContain('Fehler: Limit für Fable erreicht (wieder frei: Dec 8, 6pm (Europe/Vienna)).');

    fs.writeFileSync(path.join(d.vault.wurzel, 'Codehaus/aktionen/limit.md'), '---\nname: Limit\nmotor: coding\nstufe: gross\n---\n[limit]');
    const c = await d.agenten.aktionStarten('Codehaus/limit', {});
    await d.agenten.leerlauf();
    expect(d.agenten.chatDetail(c.chatId).laeufe.map((l) => l.status)).toEqual(['fehler']);
  });

  it('gewöhnlicher Fehler und Abbruch → kein Ersatzlauf', async () => {
    const d = await dorfMitAktion('gross');
    const a = await d.agenten.aktionStarten('Uni/gross', { auftrag: '[fehler]' });
    const b = await d.agenten.aktionStarten('Uni/gross', { auftrag: '[warte 2000] [limit]' });
    await new Promise((r) => setTimeout(r, 50));
    d.agenten.abbrechen(b.laufId);
    await d.agenten.leerlauf();
    expect(d.agenten.chatDetail(a.chatId).laeufe.map((l) => l.status)).toEqual(['fehler']);
    expect(d.agenten.chatDetail(b.chatId).laeufe.map((l) => l.status)).toEqual(['abgebrochen']);
  });
});
