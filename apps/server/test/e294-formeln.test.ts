import { describe, expect, it } from 'vitest';
import { matheVorbereiten } from '@dorf/shared';
import { FORMELN } from '../src/agenten/kontext.js';

describe('E294: Formeln im Chat', () => {
  it('lässt Text ohne Formeln unverändert', () => {
    const t = 'Hallo **Leif**, nichts zu rechnen.';
    expect(matheVorbereiten(t)).toBe(t);
  });

  it('lässt $…$ und $$-Blöcke stehen', () => {
    const t = 'Dann ist $v^T H v > 0$ und\n\n$$\nh_{ii} = e_i^T H e_i\n$$\n';
    expect(matheVorbereiten(t)).toBe(t);
  });

  it('macht aus einer Zeile $$ … $$ einen Block', () => {
    expect(matheVorbereiten('Also:\n\n$$a^2 + b^2 = c^2$$\n\nfertig')).toBe('Also:\n\n$$\na^2 + b^2 = c^2\n$$\n\nfertig');
  });

  it('übersetzt \\( \\) und \\[ \\]', () => {
    expect(matheVorbereiten('Für \\(x > 0\\) gilt')).toBe('Für $x > 0$ gilt');
    expect(matheVorbereiten('Rechnung:\n\\[\n\\int_0^1 x\\,dx = \\tfrac12\n\\]\nEnde')).toBe('Rechnung:\n\n$$\n\\int_0^1 x\\,dx = \\tfrac12\n$$\n\nEnde');
  });

  it('schützt Geldbeträge mit Dollar', () => {
    expect(matheVorbereiten('Kostet 0,50 $ am Tag, höchstens 2 $.')).toBe('Kostet 0,50 \\$ am Tag, höchstens 2 \\$.');
    // Formel, die auf eine Ziffer endet, bleibt
    expect(matheVorbereiten('mit $x = 5$ und')).toBe('mit $x = 5$ und');
  });

  it('fasst Code nicht an', () => {
    const t = 'Im Code `echo $HOME \\(x\\)` und\n\n```sh\nprice=5 $\n\\[ nichts \\]\n```\n\naber \\(y\\)';
    expect(matheVorbereiten(t)).toBe('Im Code `echo $HOME \\(x\\)` und\n\n```sh\nprice=5 $\n\\[ nichts \\]\n```\n\naber $y$');
  });

  it('Agenten bekommen die Regel im Systemprompt', () => {
    expect(FORMELN).toContain('$…$');
    expect(FORMELN).toContain('$$…$$');
  });
});
