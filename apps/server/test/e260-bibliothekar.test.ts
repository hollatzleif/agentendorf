import fs from 'node:fs';
import path from 'node:path';
import { execSync } from 'node:child_process';
import { describe, expect, it } from 'vitest';
import { bibliothekarPruefen, sortierenPruefen, vomCodeVerwaltet, werkzeugprofil } from '../src/agenten/leine.js';
import { aktionenListe } from '../src/agenten/aktionen.js';
import { eigeneLinksAnpassen, linksErsetzen } from '../src/vault/links.js';
import { neueUnsortierte, sortierenVorStart, sortierZeilen } from '../src/bibliothekar.js';
import { testDorf } from './hilfen.js';

/** E260: Bibliothekar – stelle_aendern nur im eigenen Fenster, Sortieren mit Sperrliste, Links, Protokoll, Rückgängig, Zeitplan-Prüfung */
const w = (n: string, e: unknown) => `<<werkzeug ${n} ${JSON.stringify(e)}>>`;
const kopf = (werkzeuge: string, eingaben = '') => `---\nname: Test\nmotor: claude-code\nstufe: klein\nwerkzeuge: [vault_lesen, ${werkzeuge}]\n${eingaben}---\n`;
const BIB_EINGABEN = 'eingaben:\n  - name: pfad\n  - name: auswahl\n    pflicht: nein\n';
const SORT_EINGABEN = 'eingaben:\n  - name: probelauf\n    pflicht: nein\n';

function werkzeugTexte(d: Awaited<ReturnType<typeof testDorf>>, chatId: string) {
  return d.agenten
    .chatDetail(chatId)
    .nachrichten.filter((n) => n.rolle === 'werkzeug')
    .map((n) => n.text);
}

describe('Bibliothekar (E260)', () => {
  it('Leine: Werkzeuge nur über bibliothekar/sortieren, nur im Gebäude Bibliothek; Vorlagen sind gültig', async () => {
    expect(werkzeugprofil({ werkzeuge: ['bibliothekar'], fremdinhalte: false }).dorf).toContain('stelle_aendern');
    expect(werkzeugprofil({ werkzeuge: ['sortieren'], fremdinhalte: false }).dorf).toContain('bibliothek_verschieben');
    const ohne = werkzeugprofil({ werkzeuge: ['vault_schreiben'], fremdinhalte: false }).dorf;
    expect(ohne).not.toContain('stelle_aendern');
    expect(ohne).not.toContain('bibliothek_verschieben');
    expect(bibliothekarPruefen('Uni', ['sortieren'])).toMatch(/nur im Gebäude Bibliothek/);
    expect(bibliothekarPruefen('Bibliothek', ['sortieren', 'bibliothekar'])).toBeNull();
    const d = await testDorf();
    fs.writeFileSync(path.join(d.vault.wurzel, 'Uni/aktionen/schmuggel.md'), `${kopf('sortieren')}Text`);
    const l = await aktionenListe(d.vault);
    expect(l.find((a) => a.id === 'Uni/schmuggel')?.fehler).toMatch(/nur im Gebäude Bibliothek/);
    for (const id of ['Bibliothek/bibliothekar', 'Bibliothek/sortieren']) {
      const a = l.find((x) => x.id === id);
      expect(a, id).toBeDefined();
      expect(a!.fehler, id).toBeFalsy();
    }
    expect(l.find((x) => x.id === 'Bibliothek/sortieren')!.zeitplan).toBe('täglich 04:30');
  });

  it('Sperrliste: was der Code fest liest, bleibt liegen – jeder fest verdrahtete Vault-Pfad im Code ist abgedeckt', () => {
    for (const p of ['00_Stadtordnung/modelle.md', 'Uni/aktionen/lernen.md', 'Rathaus/schreibtisch/x.md', 'Marktplatz/todos/a.md', 'Post/eingang/2026-01-01.md', 'Uni/faecher/Analysis', 'Uni/faecher/Analysis/aufgaben/blatt1.pdf', 'Uni/faecher/Analysis/karten.md', 'Uni/noten.md', 'Boerse/depot.md', 'Bank/einstellungen.md', 'Hafen/00_Flottenbericht.md', 'Bibliothek/sortieren/2026-12-01.md', 'Kirchturm/gebaeude.md', 'Uni/chats/x.md'])
      expect(vomCodeVerwaltet(p), p).toBe(true);
    for (const p of ['Bibliothek/scan_0012.pdf', 'Uni/faecher/Analysis/folien/kap3.pdf', 'Uni/skript.pdf', 'Projekte/idee.md', 'Atelier/bilder/foto.png'])
      expect(vomCodeVerwaltet(p), p).toBe(false);
    expect(sortierenPruefen('Bibliothek/a.pdf', 'Uni/faecher/Analysis/aufgaben/a.pdf')).toMatch(/Nach .* darf nichts/);
    expect(sortierenPruefen('Bibliothek/a.pdf', 'a.pdf')).toMatch(/Ganz oben/);
    expect(sortierenPruefen('Bibliothek/a.pdf', 'Bibliothek/a.md')).toMatch(/endung/i);
    expect(sortierenPruefen('Bibliothek/a.pdf', '../a.pdf')).toBeTruthy();
    expect(sortierenPruefen('Bibliothek/a.pdf', 'Uni/faecher/Analysis/folien/a.pdf')).toBeNull();
    // fest verdrahtete Pfade aus dem Server-Code (Zeichenketten „Gebäude/…“): jede Datei darunter ist gesperrt, außer den bewusst freien
    const roh = execSync(`grep -rhoE "['\\\`\\"](00_Stadtordnung|Rathaus|Marktplatz|Post|Uni|Bank|Boerse|Corpshaus|Einkaufsladen|Hafen|Kirchturm)/[A-Za-z0-9_./-]+" src`, { cwd: path.join(__dirname, '..'), encoding: 'utf8' });
    const pfade = [...new Set(roh.split('\n').map((z) => z.slice(1)).filter(Boolean))];
    const frei = ['Uni/archiv/aenderungen/', 'Uni/faecher/', 'Uni/moodle-durchsehen']; // + Aktions-IDs (keine Pfade) // Archiv ist ohnehin gesperrt (*/archiv/**); faecher/ nur als Präfix im Code
    const offen = pfade.filter((p) => !frei.includes(p) && !vomCodeVerwaltet(p.endsWith('/') ? `${p}x.md` : p.includes('.') ? p : `${p}/x.md`));
    expect(offen).toEqual([]);
  });

  it('stelle_aendern: nur im Bibliothekar-Chat, nur die eigene Datei, mit Archiv und Rückgängig', async () => {
    const d = await testDorf();
    const W = d.vault.wurzel;
    fs.writeFileSync(path.join(W, 'Bibliothek/skript.md'), '# Skript\n\nDie Ableitung von x² ist x.\n');
    fs.writeFileSync(path.join(W, 'Bibliothek/anderes.md'), 'Die Ableitung von x² ist x.\n');
    fs.writeFileSync(path.join(W, 'Bibliothek/aktionen/bibliothekar.md'), `${kopf('bibliothekar', BIB_EINGABEN)}${w('stelle_aendern', { alt: 'ist x.', neu: 'ist 2x.' })}\n${w('stelle_aendern', { alt: 'gibt es nicht', neu: 'x' })}\n`);
    const r = await d.agenten.aktionStarten('Bibliothek/bibliothekar', { pfad: 'Bibliothek/skript.md', auswahl: 'ist x.' });
    await d.agenten.leerlauf();
    const t = werkzeugTexte(d, r.chatId);
    expect(t[0]).toMatch(/^stelle_aendern: Geändert in Bibliothek\/skript\.md/);
    expect(t[1]).toMatch(/steht so nicht/);
    expect(fs.readFileSync(path.join(W, 'Bibliothek/skript.md'), 'utf8')).toContain('ist 2x.');
    expect(fs.readFileSync(path.join(W, 'Bibliothek/anderes.md'), 'utf8')).toContain('ist x.'); // andere Datei unberührt
    const e = d.agenten.rueckgaengig.liste().find((x) => x.titel.startsWith('Der Bibliothekar hat skript.md geändert'))!;
    expect(e).toBeDefined();
    await d.agenten.rueckgaengig.zuruecknehmen(e.id);
    expect(fs.readFileSync(path.join(W, 'Bibliothek/skript.md'), 'utf8')).toContain('ist x.');

    // gleiche Werkzeuge in einer anderen Bibliothek-Aktion → verweigert (keine Herkunft)
    fs.writeFileSync(path.join(W, 'Bibliothek/aktionen/fremd.md'), `${kopf('bibliothekar', BIB_EINGABEN)}${w('stelle_aendern', { alt: 'ist x.', neu: 'ist 3x.' })}\n`);
    const r2 = await d.agenten.aktionStarten('Bibliothek/fremd', { pfad: 'Bibliothek/anderes.md' });
    await d.agenten.leerlauf();
    expect(werkzeugTexte(d, r2.chatId)[0]).toMatch(/verweigert.*nur im Bibliothekar-Fenster/i);
    // Regeln des Dorfs ändert er nie, auch wenn das Fenster darauf geöffnet wurde
    const r3 = await d.agenten.aktionStarten('Bibliothek/bibliothekar', { pfad: 'Bibliothek/gebaeude.md' });
    await d.agenten.leerlauf();
    expect(werkzeugTexte(d, r3.chatId)[0]).toMatch(/verweigert.*Regeln/i);
  });

  it('bibliothek_verschieben: Sperrliste, ASCII-Name, Links mitführen, Protokoll, Obergrenze, Probelauf, Rückgängig samt Links', async () => {
    const d = await testDorf();
    const W = d.vault.wurzel;
    fs.mkdirSync(path.join(W, 'Uni/faecher/Analysis/folien'), { recursive: true });
    fs.writeFileSync(path.join(W, 'Bibliothek/scan_0012.pdf'), '%PDF-1.4');
    fs.writeFileSync(path.join(W, 'Bibliothek/lose-notiz.md'), 'Siehe [Skript](scan_0012.pdf) und [Bild](bilder/a.png).\n');
    fs.mkdirSync(path.join(W, 'Bibliothek/bilder'));
    fs.writeFileSync(path.join(W, 'Bibliothek/bilder/a.png'), 'png');
    fs.writeFileSync(path.join(W, 'Projekte.md'), 'oben');
    fs.mkdirSync(path.join(W, 'Notizen'));
    fs.writeFileSync(path.join(W, 'Notizen/verweis.md'), 'Vault-Pfad: [[Bibliothek/scan_0012.pdf|Skript]] und [x](../Bibliothek/lose-notiz.md)\n');
    const ops = [
      w('bibliothek_verschieben', { von: 'Bibliothek/scan_0012.pdf', nach: 'Uni/faecher/Analysis/folien/Analysis Kapitel 3 – Übersicht.pdf', grund: 'Analysis-Folien' }),
      w('bibliothek_verschieben', { von: 'Bibliothek/lose-notiz.md', nach: 'Notizen/archivierte/lose-notiz.md', grund: 'Notiz' }),
      w('bibliothek_verschieben', { von: 'Uni/aktionen/lernen.md', nach: 'Bibliothek/lernen.md', grund: 'nein' }),
      w('bibliothek_verschieben', { von: 'Bibliothek/bilder/a.png', nach: 'Uni/faecher/Analysis/aufgaben/a.png', grund: 'nein' }),
    ];
    fs.writeFileSync(path.join(W, 'Bibliothek/aktionen/sortieren.md'), `${kopf('sortieren', SORT_EINGABEN)}${ops.join('\n')}\n`);
    const r = await d.agenten.aktionStarten('Bibliothek/sortieren', {});
    await d.agenten.leerlauf();
    const t = werkzeugTexte(d, r.chatId);
    expect(t[0]).toContain('Verschoben: Bibliothek/scan_0012.pdf → Uni/faecher/Analysis/folien/Analysis Kapitel 3 - Uebersicht.pdf');
    const neuPdf = /→ (Uni\/faecher\/Analysis\/folien\/[^;]+\.pdf)/.exec(t[0]!)![1]!;
    expect(neuPdf).toMatch(/^[\x20-\x7e]+$/); // ASCII
    expect(t[2]).toMatch(/verweigert.*Uni\/aktionen\/lernen\.md/i);
    expect(t[3]).toMatch(/verweigert.*Nach .* darf nichts/i);
    // Links: Wikilink mit vollem Pfad in einer anderen Notiz; relativer Link in der verschobenen Notiz selbst
    expect(fs.readFileSync(path.join(W, 'Notizen/verweis.md'), 'utf8')).toBe(`Vault-Pfad: [[${neuPdf}|Skript]] und [x](archivierte/lose-notiz.md)\n`);
    const notiz = fs.readFileSync(path.join(W, 'Notizen/archivierte/lose-notiz.md'), 'utf8');
    expect(notiz).toContain('](../../Bibliothek/bilder/a.png)');
    expect(notiz).toContain(`](../../${neuPdf.split('/').map(encodeURIComponent).join('/')})`);
    // Protokoll + Zeitung
    const prot = fs.readdirSync(path.join(W, 'Bibliothek/sortieren'));
    expect(prot).toHaveLength(1);
    const tag = prot[0]!.replace('.md', '');
    expect(fs.readFileSync(path.join(W, 'Bibliothek/sortieren', prot[0]!), 'utf8')).toContain('Bibliothek/scan_0012.pdf → ');
    expect(await sortierZeilen(d.vault, [tag])).toEqual(['📚 Der Bibliothekar hat 2 Dateien einsortiert – jede lässt sich im Rathaus zurücknehmen.']);
    // Rückgängig: Datei zurück, Links wie vorher
    const e = d.agenten.rueckgaengig.liste().find((x) => x.titel.includes('Bibliothek/scan_0012.pdf'))!;
    await d.agenten.rueckgaengig.zuruecknehmen(e.id);
    expect(fs.existsSync(path.join(W, 'Bibliothek/scan_0012.pdf'))).toBe(true);
    expect(fs.readFileSync(path.join(W, 'Notizen/verweis.md'), 'utf8')).toContain('[[Bibliothek/scan_0012.pdf|Skript]]');

    // Probelauf: nichts verschoben
    fs.writeFileSync(path.join(W, 'Bibliothek/aktionen/sortieren.md'), `${kopf('sortieren', SORT_EINGABEN)}${w('bibliothek_verschieben', { von: 'Bibliothek/scan_0012.pdf', nach: 'Notizen/scan.pdf', grund: 'x' })}\n`);
    const p = await d.agenten.aktionStarten('Bibliothek/sortieren', { probelauf: 'ja' });
    await d.agenten.leerlauf();
    expect(werkzeugTexte(d, p.chatId)[0]).toMatch(/Probelauf/);
    expect(fs.existsSync(path.join(W, 'Bibliothek/scan_0012.pdf'))).toBe(true);

    // Obergrenze: 20 je Lauf
    for (let i = 0; i < 22; i++) fs.writeFileSync(path.join(W, `Bibliothek/d${i}.txt`), String(i));
    fs.writeFileSync(path.join(W, 'Bibliothek/aktionen/sortieren.md'), `${kopf('sortieren', SORT_EINGABEN)}${Array.from({ length: 22 }, (_, i) => w('bibliothek_verschieben', { von: `Bibliothek/d${i}.txt`, nach: `Notizen/d${i}.txt`, grund: 'x' })).join('\n')}\n`);
    const g = await d.agenten.aktionStarten('Bibliothek/sortieren', {});
    await d.agenten.leerlauf();
    const tg = werkzeugTexte(d, g.chatId);
    expect(tg.filter((x) => x.includes('Verschoben:'))).toHaveLength(20);
    expect(tg[20]).toMatch(/Höchstens 20/);
  });

  it('Links: relative, spitze Klammern, Anker, URL-kodiert; fremde Adressen bleiben', () => {
    expect(linksErsetzen('A/n.md', '[a](../B/x%20y.pdf#s2) [b](<../B/x y.pdf>) [c](https://e.at/B/x y.pdf) [d](B/x%20y.pdf)', 'B/x y.pdf', 'C/z.pdf')).toBe('[a](../C/z.pdf#s2) [b](<../C/z.pdf>) [c](https://e.at/B/x y.pdf) [d](C/z.pdf)');
    expect(linksErsetzen('A/n.md', 'nichts [[x]]', 'B/x.md', 'C/x.md')).toBeNull();
    expect(eigeneLinksAnpassen('[a](bild.png) [b](fehlt.png)', 'A/n.md', 'A/tief/n.md', (p) => p === 'A/bild.png')).toBe('[a](../bild.png) [b](fehlt.png)');
  });

  it('Zeitplan: ohne neue Dateien kein Lauf; mit neuen die Liste als Eingabe', async () => {
    const d = await testDorf();
    const W = d.vault.wurzel;
    // frischer Vault: nur Vorlagen (alles vom Code verwaltet) → nichts Neues
    expect(await neueUnsortierte(d.vault, 0)).toEqual([]);
    expect(await sortierenVorStart({ db: d.db, vault: d.vault })).toEqual({ ueberspringen: 'übersprungen: nichts Neues zum Sortieren' });
    fs.writeFileSync(path.join(W, 'Bibliothek/neu.pdf'), '%PDF');
    fs.writeFileSync(path.join(W, 'Rathaus/notizen.md'), 'x'); // vom Code verwaltet → zählt nicht
    expect(await sortierenVorStart({ db: d.db, vault: d.vault })).toEqual({ eingaben: { neu: '- Bibliothek/neu.pdf' } });
  });
});
