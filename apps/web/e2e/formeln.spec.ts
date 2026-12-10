import { expect, test, type Page } from '@playwright/test';
import { appleAn } from './apple-hilfe';

/**
 * E294: Formeln in jedem Chat mit KaTeX gesetzt ($…$, $$…$$) – und das Bibliothekar-Fenster sauber: die Eingabe liegt
 * unten im Fenster, nichts scheint darunter oder dahinter durch. Mit E2E_BILDER=<ordner> legt der Test Bildschirmfotos ab.
 */
async function anmelden(page: Page) {
  await page.addInitScript(() => localStorage.setItem('dorf-ansicht', 'liste'));
  await page.goto('/');
  await page.getByLabel('Passwort').fill('e2e-Passwort-sehr-lang-1');
  await page.getByRole('button', { name: 'Ins Dorf' }).click();
  await expect(page.getByRole('heading', { name: 'Dorfplatz' }).or(page.getByTestId('dorf-leinwand'))).toBeVisible();
}

async function foto(page: Page, name: string) {
  if (process.env.E2E_BILDER) await page.screenshot({ path: `${process.env.E2E_BILDER}/${name}.png` });
}

for (const design of ['dorf', 'apple'] as const) {
  test(`E294 ${design}: Bibliothekar setzt Formeln, Eingabe liegt sauber unten`, async ({ page }, info) => {
    test.setTimeout(90_000);
    if (design === 'apple') await appleAn(page);
    await anmelden(page);
    const origin = new URL(page.url()).origin;
    const pfad = `E294-${design}-${info.project.name}/skript-${Date.now()}.md`;
    expect((await page.request.put('/api/vault/datei', { headers: { origin }, data: { pfad, inhalt: '# Hesse\n\nTestvektoren zeigen, ob ein Punkt ein Sattel ist.', neu: true } })).ok()).toBe(true);
    await page.goto(`/lesen?pfad=${encodeURIComponent(pfad)}`);
    const absatz = page.getByTestId('reader').getByText('Testvektoren zeigen');
    await absatz.selectText();
    await page.getByTestId('auswahl-leiste').locator('[data-aktion="fragen"]').click();
    const fenster = page.getByTestId('bibliothekar');
    await fenster.getByLabel('Frage an den Bibliothekar').fill('[mathe] Wie zeige ich das?');
    await fenster.getByRole('button', { name: /Fragen/ }).click();
    const agent = fenster.locator('.nachricht.agent').last();
    await expect(agent.locator('.katex').first()).toBeVisible({ timeout: 30_000 });
    // Formeln gesetzt, kein roher Quelltext; Geldbetrag bleibt Text
    expect(await agent.locator('.katex').count()).toBeGreaterThan(5);
    await expect(agent.locator('.katex-display').first()).toBeVisible();
    // sichtbarer Text (KaTeX hängt den Quelltext unsichtbar als MathML-Annotation an)
    const sichtbar = await agent.evaluate((e) => (e as HTMLElement).innerText);
    expect(sichtbar).not.toContain('$v^T');
    expect(sichtbar).not.toContain('\\begin');
    await expect(agent).toContainText('0,50 $ am Tag');
    await expect(agent.locator('.katex-error')).toHaveCount(0);

    // Eingabe: ganz unten im Fenster, darunter nichts mehr vom Verlauf
    const f = (await fenster.boundingBox())!;
    const eingabe = fenster.locator('.chat-eingabe');
    await expect(eingabe).toBeVisible();
    const e = (await eingabe.boundingBox())!;
    expect(f.y + f.height - (e.y + e.height)).toBeLessThan(16);
    expect(e.y + e.height).toBeLessThanOrEqual(f.y + f.height + 1);
    // der Verlauf scrollt in seinem eigenen Bereich ÜBER der Eingabe
    const verlauf = (await fenster.locator('.nachrichten').boundingBox())!;
    expect(verlauf.y + verlauf.height).toBeLessThanOrEqual(e.y + 1);
    await foto(page, `e294-${design}-${info.project.name}`);
  });
}
