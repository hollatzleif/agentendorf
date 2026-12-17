import fs from 'node:fs';
import path from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { testDorf } from './hilfen.js';
import { dorfStarten } from '../src/dorf.js';
import { EDGAR_GEDAECHTNIS, EDGAR_GEDAECHTNIS_ALT, EDGAR_PERSOENLICHKEIT } from '../src/agenten/werkzeuge-edgar.js';

/**
 * E308: Edgar hat im Vault memory.md (pflegt er selbst) und personality.md (schreibt nur Leif) unter Rathaus/edgar/.
 * Beide Dateien kommen gleich beim Start; das alte gedaechtnis.md wird einmal zu memory.md.
 */
const offen: { app: { close(): Promise<unknown> } }[] = [];
afterEach(async () => {
  for (const d of offen.splice(0)) await d.app.close();
});

describe('E308: Edgars Dateien im Vault', () => {
  it('legt memory.md und personality.md beim Start an', async () => {
    const d = await testDorf();
    offen.push(d);
    expect((await d.vault.lesen(EDGAR_GEDAECHTNIS)).inhalt).toContain('# Gedächtnis');
    expect((await d.vault.lesen(EDGAR_PERSOENLICHKEIT)).inhalt).toContain('# Wer Edgar ist');
    expect(await d.vault.existiert(EDGAR_GEDAECHTNIS_ALT)).toBe(false);
  });

  it('ergänzt sie in einem bestehenden Vault und übernimmt das alte gedaechtnis.md', async () => {
    const d = await testDorf();
    // Stand vor E308: kein memory.md/personality.md, aber Edgar hat sich schon etwas gemerkt
    fs.rmSync(path.join(d.vault.wurzel, EDGAR_GEDAECHTNIS));
    fs.rmSync(path.join(d.vault.wurzel, EDGAR_PERSOENLICHKEIT));
    fs.writeFileSync(path.join(d.vault.wurzel, EDGAR_GEDAECHTNIS_ALT), 'Leif mag Timer mit 25 Minuten.');
    await d.app.close();
    const d2 = await dorfStarten(d.konfig, { beobachten: false });
    offen.push(d2);
    expect((await d2.vault.lesen(EDGAR_GEDAECHTNIS)).inhalt).toBe('Leif mag Timer mit 25 Minuten.');
    expect(await d2.vault.existiert(EDGAR_GEDAECHTNIS_ALT)).toBe(false);
    expect((await d2.vault.lesen(EDGAR_PERSOENLICHKEIT)).inhalt).toContain('# Wer Edgar ist');
  });

  it('überschreibt Leifs Fassungen nie – und ein gedaechtnis.md neben memory.md bleibt liegen', async () => {
    const d = await testDorf();
    fs.writeFileSync(path.join(d.vault.wurzel, EDGAR_PERSOENLICHKEIT), 'Edgar spricht wie ein Pirat.');
    fs.writeFileSync(path.join(d.vault.wurzel, EDGAR_GEDAECHTNIS), 'Neu.');
    fs.writeFileSync(path.join(d.vault.wurzel, EDGAR_GEDAECHTNIS_ALT), 'Alt.');
    await d.app.close();
    const d2 = await dorfStarten(d.konfig, { beobachten: false });
    offen.push(d2);
    expect((await d2.vault.lesen(EDGAR_PERSOENLICHKEIT)).inhalt).toBe('Edgar spricht wie ein Pirat.');
    expect((await d2.vault.lesen(EDGAR_GEDAECHTNIS)).inhalt).toBe('Neu.');
    expect((await d2.vault.lesen(EDGAR_GEDAECHTNIS_ALT)).inhalt).toBe('Alt.');
  });

  it('die Persönlichkeit steht im Kontext von Edgar im Edge-Fenster – vor seinen Regeln', async () => {
    const d = await testDorf();
    offen.push(d);
    fs.writeFileSync(path.join(d.vault.wurzel, EDGAR_PERSOENLICHKEIT), 'Edgar spricht wie ein Pirat.');
    const chatId = (await d.edge.stand()).chatId;
    const k = await d.edge.kontext(chatId);
    expect(k).toContain(`<edgar_persoenlichkeit pfad="${EDGAR_PERSOENLICHKEIT}">\nEdgar spricht wie ein Pirat.\n</edgar_persoenlichkeit>`);
    expect(k.indexOf('Edgar spricht wie ein Pirat.')).toBeLessThan(k.indexOf('Du bist **Edgar**'));
    expect(k).toContain(`<edgar_gedaechtnis pfad="${EDGAR_GEDAECHTNIS}">`);
    // Wünsche am PC: der Dorf-Edgar verweist auf den Programm-Edgar statt nur „kann ich nicht“
    expect(k).toContain('kommst NICHT an Leifs PC');
    expect(k).toContain('Einstellungen → Edgar & Geräte');
  });
});
