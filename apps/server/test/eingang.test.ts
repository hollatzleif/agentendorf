import { describe, expect, it } from 'vitest';
import { eingangEinordnen, platzhalter, vorlageFuellen, vorlagenVorschlaege } from '@dorf/shared';

/** E266: Einordnen ohne KI, Platzhalter, Vorschläge aus wiederkehrenden Aufträgen */
describe('Eingang einordnen (E266)', () => {
  const art = (t: string) => eingangEinordnen(t).art;
  it('rät die Art', () => {
    expect(art('Zahnpasta kaufen')).toBe('todo');
    expect(art('Prüfung Mathe anmelden')).toBe('todo');
    expect(art('Schreibtisch aufräumen')).toBe('todo');
    expect(art('Kapitel 3 lesen bis Fr')).toBe('todo');
    expect(art('morgen 14 Uhr Zahnarzt')).toBe('termin');
    expect(art('Fr 9:30 Sprechstunde')).toBe('termin');
    expect(art('20.12. 18:30 Kneipe')).toBe('termin');
    expect(art('morgen Wäsche waschen')).toBe('todo');
    expect(art('Recherchier mir günstige Flüge nach Wien')).toBe('auftrag');
    expect(art('Schreib eine Mail an Prof. Huber wegen der Abgabe')).toBe('auftrag');
    expect(art('Fass Uni/skript.pdf zusammen')).toBe('auftrag');
    expect(art('Wann hat die Mensa offen?')).toBe('auftrag');
    expect(art('kannst du mir die Fristen zeigen')).toBe('auftrag');
    expect(art('Idee: Dorf-Fest im Sommer')).toBe('notiz');
    expect(art('x'.repeat(200))).toBe('notiz');
  });
  it('Präfix entscheidet und wird entfernt', () => {
    expect(eingangEinordnen('notiz: morgen 14 Uhr war schön')).toEqual({ art: 'notiz', text: 'morgen 14 Uhr war schön', grund: 'Präfix' });
    expect(eingangEinordnen('BM: Mathe lernen').art).toBe('auftrag');
    expect(eingangEinordnen('todo: Wann ist Abgabe?').art).toBe('todo');
    expect(eingangEinordnen('termin: Fr Oma').art).toBe('termin');
  });
});

describe('Auftrags-Vorlagen (E266)', () => {
  it('Platzhalter finden und füllen', () => {
    expect(platzhalter('Fass {datei} in {n} Punkten zusammen, {datei} ist wichtig')).toEqual(['datei', 'n']);
    expect(vorlageFuellen('Fass {datei} in {n} Punkten', { datei: 'a.pdf', n: ' ' })).toBe('Fass a.pdf in {n} Punkten');
  });
  it('Vorschläge ab drei gleichen Anfängen, ohne schon vorhandene', () => {
    const texte = [
      'Fass mir das Skript Statistik zusammen',
      'Fass mir das Skript Algebra zusammen',
      'Zahnarzt anrufen',
      'fass mir das Skript Logik zusammen!',
      'Wie wird das Wetter?',
      'Wie wird das Wetter?',
      'Wie wird das Wetter?',
    ];
    const v = vorlagenVorschlaege(texte);
    expect(v.map((x) => [x.text, x.anzahl])).toEqual([
      ['Fass mir das Skript {details}', 3],
      ['Wie wird das Wetter?', 3],
    ]);
    expect(vorlagenVorschlaege(texte, ['Wie wird das Wetter {ort}?']).map((x) => x.text)).toEqual(['Fass mir das Skript {details}']);
    expect(vorlagenVorschlaege(texte.slice(0, 2))).toEqual([]);
  });
});
