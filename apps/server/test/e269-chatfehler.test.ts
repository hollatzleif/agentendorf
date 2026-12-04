import { describe, expect, it } from 'vitest';
import { testDorf } from './hilfen.js';

/** E269: die Chat-Seite erfährt „ungelesen“ (sonst meldet sie nie „gelesen“); der Schreibtisch ist nach letzter Nachricht sortiert */
describe('Chat-Fehler (E269)', () => {
  it('chatDetail liefert ungelesen, bis der Chat als gelesen gemeldet ist', async () => {
    const d = await testDorf();
    const a = await d.schreibtisch.anlegen({ text: 'Wie spät ist es?', quelle: 'app' });
    await d.buergermeister.starten(a.id);
    await d.agenten.leerlauf();
    d.uhr.vor(1000);
    const chatId = d.schreibtisch.holen(a.id).chatId!;
    expect(d.agenten.chatDetail(chatId).ungelesen).toBe(true);
    expect(d.agenten.ungelesen().gesamt).toBe(1);
    d.agenten.chatGelesen(chatId);
    expect(d.agenten.chatDetail(chatId).ungelesen).toBeUndefined();
    expect(d.agenten.ungelesen().gesamt).toBe(0);
  });

  it('Schreibtisch: eine alte Aufgabe mit neuer Nachricht steht wieder oben', async () => {
    const d = await testDorf();
    const alt = await d.schreibtisch.anlegen({ text: 'Alte Aufgabe zum Seminar', quelle: 'app' });
    await d.buergermeister.starten(alt.id);
    await d.agenten.leerlauf();
    d.uhr.vor(3_600_000);
    const neu = await d.schreibtisch.anlegen({ text: 'Neue Aufgabe', quelle: 'app' });
    await d.buergermeister.starten(neu.id);
    await d.agenten.leerlauf();
    expect(d.schreibtisch.liste().map((x) => x.id)).toEqual([neu.id, alt.id]);
    // Leif schreibt im alten Chat weiter
    d.uhr.vor(3_600_000);
    const jetzt = d.uhr.jetzt();
    d.agenten.nachrichtSenden(d.schreibtisch.holen(alt.id).chatId!, 'Noch eine Frage dazu');
    await d.agenten.leerlauf();
    const liste = d.schreibtisch.liste();
    expect(liste.map((x) => x.id)).toEqual([alt.id, neu.id]);
    expect(Date.parse(liste[0]!.zuletzt!)).toBeGreaterThanOrEqual(jetzt);
    expect(liste[0]!.erstellt).toBe(d.schreibtisch.holen(alt.id).erstellt);
    // eine Aufgabe ohne Chat zählt mit ihrem Anlegedatum
    d.uhr.vor(1000);
    const ohne = await d.schreibtisch.anlegen({ text: 'Nur hingelegt', quelle: 'app' });
    expect(d.schreibtisch.liste()[0]!.id).toBe(ohne.id);
  });
});
