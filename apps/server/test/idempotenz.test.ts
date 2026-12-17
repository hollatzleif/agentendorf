import { describe, expect, it } from 'vitest';
import { dbOeffnen } from '../src/db.js';
import { einmaligBauen } from '../src/idempotenz.js';
import { TestUhr } from '../src/uhr.js';

/** E303: Vorgangs-IDs – auch wenn die Wiederholung kommt, während der erste Versuch noch läuft */
describe('einmalig', () => {
  const bauen = () => einmaligBauen(dbOeffnen(':memory:'), new TestUhr(Date.UTC(2026, 11, 17, 3, 0)));

  it('Wiederholung während des ersten Versuchs → wartet auf dessen Ergebnis, führt nicht doppelt aus', async () => {
    const einmalig = bauen();
    let aufrufe = 0;
    let fertig: (wert: { nr: number }) => void = () => undefined;
    const f = () => {
      aufrufe++;
      return new Promise<{ nr: number }>((ok) => (fertig = ok));
    };
    const erster = einmalig('vorgang-0001', f);
    const zweiter = einmalig('vorgang-0001', f);
    const anderer = einmalig('vorgang-0002', async () => ({ nr: 99 }));
    expect(aufrufe).toBe(1);
    fertig({ nr: 1 });
    expect(await erster).toEqual({ nr: 1 });
    expect(await zweiter).toEqual({ nr: 1 });
    expect(await anderer).toEqual({ nr: 99 });
    // danach kommt die Antwort aus dem Gedächtnis
    expect(await einmalig('vorgang-0001', f)).toEqual({ nr: 1 });
    expect(aufrufe).toBe(1);
  });

  it('scheitert der erste Versuch, scheitern beide – und der nächste versucht es neu', async () => {
    const einmalig = bauen();
    let aufrufe = 0;
    let scheitern: (grund: Error) => void = () => undefined;
    const f = () => {
      aufrufe++;
      return new Promise<string>((_ok, nein) => (scheitern = nein));
    };
    const erster = einmalig('vorgang-0003', f);
    const zweiter = einmalig('vorgang-0003', f);
    scheitern(new Error('Google antwortet nicht'));
    await expect(erster).rejects.toThrow('Google antwortet nicht');
    await expect(zweiter).rejects.toThrow('Google antwortet nicht');
    expect(aufrufe).toBe(1);
    expect(await einmalig('vorgang-0003', async () => 'jetzt')).toBe('jetzt');
  });

  it('ohne ID wird jedes Mal ausgeführt', async () => {
    const einmalig = bauen();
    let aufrufe = 0;
    await einmalig(undefined, async () => ++aufrufe);
    await einmalig(undefined, async () => ++aufrufe);
    expect(aufrufe).toBe(2);
  });
});
