import { expect, test, type Page } from '@playwright/test';
import { appleAn } from './apple-hilfe';

/**
 * E296/E308/E309: Der Knopf „Edgar“ (nur am PC) und Einstellungen → Edgar & Geräte. Seit E309 ist Edgar ein eigenes
 * Programm – die Seite /edge gibt es nicht mehr; im Browser führt der Knopf zur Einrichtung (mit Download, sobald der
 * Installer ausgeliefert ist). Mit E2E_BILDER=<ordner> legt der Test Fotos ab.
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

test('E296: Knopf „Edge-Fenster“ nur am PC', async ({ page }, info) => {
  await anmelden(page);
  if (info.project.name === 'handy') await expect(page.getByTestId('edge-knopf')).toHaveCount(0);
  else await expect(page.getByTestId('edge-knopf').first()).toBeVisible();
});

// E308: Leif fand Edgar nicht – der Knopf trägt jetzt die Aufschrift „Edgar“ (beide Looks), die Einstellungen haben einen
// eigenen Kasten mit den Schritten, und der Code steht dort, wo er geholt wurde.
for (const design of ['dorf', 'apple'] as const) {
  test(`E308 ${design}: Edgar ist zu finden – Knopf mit Aufschrift, Einstellungen „Edgar & Geräte“`, async ({ page }, info) => {
    if (design === 'apple') await appleAn(page);
    await anmelden(page);
    if (info.project.name !== 'handy') {
      const knopf = page.getByRole('button', { name: 'Edgar öffnen' }).first();
      await expect(knopf).toBeVisible();
      await expect(knopf).toContainText('Edgar');
      // die Aufschrift liegt im Knopf und wird nicht abgeschnitten
      const k = (await knopf.boundingBox())!;
      const t = (await knopf.locator('.edge-knopf-text').boundingBox())!;
      expect(t.x).toBeGreaterThanOrEqual(k.x - 0.5);
      expect(t.x + t.width).toBeLessThanOrEqual(k.x + k.width + 0.5);
    }
    await page.goto('/einstellungen?bereich=geraete');
    const kasten = page.locator('#edgar');
    // im Apple-Look ersetzt der Bereichstitel die erste Überschrift; „Geräte“ darunter bleibt sichtbar
    if (design === 'dorf') await expect(kasten.getByRole('heading', { name: 'Edgar' })).toBeVisible();
    else await expect(page.getByRole('heading', { name: 'Edgar & Geräte' })).toBeVisible();
    await expect(page.locator('#geraete').getByRole('heading', { name: 'Geräte' })).toBeVisible();
    await expect(kasten).toContainText('Rathaus/edgar/personality.md');
    await expect(kasten).toContainText('irm https://claude.ai/install.ps1 | iex');
    await kasten.getByRole('button', { name: 'Code holen' }).click();
    await expect(kasten.getByLabel('Kopplungscode')).toHaveText(/^\s*\d{6}\s*$/);
    await expect(page.locator('#geraete').getByLabel('Kopplungscode')).toHaveCount(0);
    await expect(kasten.getByRole('button', { name: 'Edgar öffnen' })).toHaveCount(info.project.name === 'handy' ? 0 : 1);
    // E309: ohne ausgelieferten Installer ein Hinweis statt Download
    await expect(kasten).toContainText('Der Installer kommt mit dem nächsten Deploy.');
    await expect(kasten.getByTestId('edgar-download')).toHaveCount(0);
  });
}

// E309: Edgar ist ein eigenes Programm. Im Browser führt der Knopf zur Einrichtung; der Download kommt aus /api/programme.
test('E309: Knopf im Browser → Einrichtung mit Download, /edge gibt es nicht mehr', async ({ page }, info) => {
  test.skip(info.project.name === 'handy', 'Den Knopf gibt es nur am PC');
  await page.route('**/api/programme', (r) =>
    r.fulfill({ json: { vorhanden: true, version: '0.9.0', windows: { datei: 'Agentendorf_0.9.0_x64-setup.exe', url: '/programme/Agentendorf_0.9.0_x64-setup.exe' }, edgar: { datei: 'Edgar_0.9.0_x64-setup.exe', url: '/programme/Edgar_0.9.0_x64-setup.exe', version: '0.9.0' } } }),
  );
  await anmelden(page);
  await page.getByRole('button', { name: 'Edgar öffnen' }).first().click();
  await expect(page).toHaveURL(/\/einstellungen\?bereich=geraete#edgar$/);
  await expect(page.getByText('Edgar ist ein eigenes Programm für Windows')).toBeVisible();
  const laden = page.locator('#edgar').getByTestId('edgar-download');
  await expect(laden).toHaveAttribute('href', '/programme/Edgar_0.9.0_x64-setup.exe');
  await expect(laden).toHaveText('Edgar für Windows herunterladen');
  await foto(page, 'e309-edgar-einrichten');
  // die alte Seite des Browser-Edgars ist weg (keine eigene Route, kein Edge-Fenster)
  await page.goto('/edge');
  await expect(page.getByTestId('edge-fenster')).toHaveCount(0);
});
