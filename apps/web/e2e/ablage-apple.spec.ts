import { expect, test } from '@playwright/test';
import { appleAn } from './apple-hilfe';
/** Nachtrag E258: im Apple-Look hing das Panel an der Glas-Kopfleiste (backdrop-filter macht sie zum Bezug für fixed) */
test('Zwischenablage im Apple-Look: Panel über die ganze Höhe, auch im gescrollten Chat', async ({ page }, info) => {
  test.setTimeout(60_000);
  await appleAn(page);
  await page.addInitScript(() => localStorage.setItem('dorf-ansicht', 'liste'));
  await page.goto('/');
  await page.getByLabel('Passwort').fill('e2e-Passwort-sehr-lang-1');
  await page.getByRole('button', { name: 'Ins Dorf' }).click();
  await page.waitForTimeout(1500);
  const origin = new URL(page.url()).origin;
  await page.request.post('/api/ablage/leeren', { headers: { origin }, data: {} });
  await page.goto('/gebaeude/Rathaus');
  const kennung = `Ablage Apple ${info.project.name} ${Date.now()}`;
  const titel = `${kennung} ${'lange Nachricht mit Pfaden Rathaus/buergermeister-todos/2026-12-02_1152_rundgang - [ ] (bis 05.12.) (FÄLLIG) '.repeat(4)}`;
  await page.getByLabel('Neue Aufgabe für den Bürgermeister').fill(titel);
  await page.getByRole('button', { name: 'Auf den Schreibtisch' }).click();
  // genau diesen Chat öffnen (oben steht sonst evtl. noch ein älterer)
  await page.locator('.chatliste li').filter({ hasText: kennung }).first().locator('a[href^="/chats/"]').click(); // Chat-Link erscheint erst, wenn der Lauf läuft
  // der Lauf muss nicht fertig sein (in der CI steht er manchmal in der Warteschlange) – der Chat genügt
  await page.getByRole('button', { name: 'Diesen Chat in die Zwischenablage legen' }).click({ timeout: 30_000 });
  await page.mouse.wheel(0, 2000);
  await page.getByTestId('ablage-knopf').click();
  await page.waitForTimeout(800);
  const panel = page.getByRole('dialog', { name: 'Zwischenablage' });
  const box = (await panel.boundingBox())!;
  expect(box.height).toBeGreaterThan(page.viewportSize()!.height * 0.8);
  await expect(panel.getByTestId('ablage-eintrag').first()).toBeVisible();
  // Tab-Übersicht (Handy) hängt ebenso an <body>
  if (info.project.name === 'handy') {
    await page.getByRole('button', { name: 'Schließen' }).first().click();
    await page.getByTestId('tab-knopf').click();
    const ue = (await page.getByRole('dialog', { name: 'Offene Fenster' }).boundingBox())!;
    expect(ue.height).toBeGreaterThan(100);
  }
});
