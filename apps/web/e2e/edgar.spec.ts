import { expect, test, type Page } from '@playwright/test';
import { appleAn } from './apple-hilfe';

/**
 * E296: Edge-Fenster mit Edgar – quer (Status | Chat | Bühne) und hochkant (Status, Bühne, Chat untereinander), in
 * beiden Looks. Edgar (Attrappe) zeigt eine Tafel, die Karte steht klein im Chat und groß auf der Bühne; Schnellknöpfe
 * zeigen ohne Edgar. Der Knopf „Edge-Fenster“ gibt es nur am PC. Mit E2E_BILDER=<ordner> legt der Test Fotos ab.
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

const box = async (page: Page, id: string) => (await page.getByTestId(id).boundingBox())!;

test('E296: Knopf „Edge-Fenster“ nur am PC', async ({ page }, info) => {
  await anmelden(page);
  if (info.project.name === 'handy') await expect(page.getByTestId('edge-knopf')).toHaveCount(0);
  else await expect(page.getByTestId('edge-knopf').first()).toBeVisible();
});

for (const design of ['dorf', 'apple'] as const) {
  for (const lage of ['quer', 'hochkant'] as const) {
    test(`E296 ${design} ${lage}: Edgar zeigt eine Tafel auf der Bühne`, async ({ page }, info) => {
      test.skip(info.project.name === 'handy', 'Das Edge-Fenster gibt es nur am PC');
      test.setTimeout(90_000);
      if (design === 'apple') await appleAn(page);
      await page.setViewportSize(lage === 'quer' ? { width: 1600, height: 450 } : { width: 450, height: 1600 });
      await anmelden(page);
      await page.goto('/edge');
      const fenster = page.getByTestId('edge-fenster');
      await expect(fenster).toHaveAttribute('data-lage', lage);
      // keine Kopfleiste/Navigation des Dorfs
      await expect(page.locator('header.kopf, .a-tableiste, .a-seitenleiste')).toHaveCount(0);

      const merke = `Tafel-${design}-${lage}-${Date.now()}`;
      const zeigen = JSON.stringify({ titel: merke, art: 'tafel', text: `## ${merke}\n\nDrei Punkte: $a^2+b^2=c^2$` });
      await page.getByTestId('edge-feld').fill(`Zeig mir das bitte <<werkzeug zeigen ${zeigen}>>`);
      await page.getByTestId('edge-feld').press('Enter');
      await expect(page.getByTestId('edge-frage').last()).toContainText('Zeig mir das bitte');

      // Karte klein im Chat, groß auf der Bühne (live über edge.geaendert)
      const buehne = page.getByTestId('edge-buehne');
      const kopf = buehne.locator('.edge-buehne-kopf h2');
      await expect(kopf).toHaveText(merke, { timeout: 30_000 });
      await expect(buehne.locator('.katex').first()).toBeVisible();
      const klein = page.getByTestId('edge-karte-klein').filter({ hasText: merke });
      await expect(klein).toBeVisible();
      await expect(page.getByTestId('edge-denkt')).toHaveCount(0, { timeout: 30_000 });

      // Anordnung
      const st = await box(page, 'edge-status');
      const b = await box(page, 'edge-buehne');
      const v = await box(page, 'edge-verlauf');
      const vp = page.viewportSize()!;
      if (lage === 'quer') {
        expect(st.x + st.width).toBeLessThanOrEqual(v.x + 1);
        expect(v.x + v.width).toBeLessThanOrEqual(b.x + 1);
        expect(b.width).toBeGreaterThan(vp.width * 0.4);
      } else {
        expect(st.y + st.height).toBeLessThanOrEqual(b.y + 1);
        expect(b.y + b.height).toBeLessThanOrEqual(v.y + 1);
        expect(b.height).toBeGreaterThan(vp.height * 0.3);
      }
      // nichts läuft aus dem Fenster
      const breite = await page.evaluate(() => [document.documentElement.scrollWidth, document.documentElement.scrollHeight]);
      expect(breite[0]).toBeLessThanOrEqual(vp.width);
      expect(breite[1]).toBeLessThanOrEqual(vp.height);
      // die Eingabe liegt unten im Chat und ist sichtbar
      await expect(page.getByTestId('edge-feld')).toBeInViewport();
      await foto(page, `e296-${design}-${lage}-tafel`);

      // Schnellknopf: To-dos ohne Edgar
      await page.getByTestId('edge-schnell-todos').click();
      await expect(kopf).toHaveText('To-dos');
      // ältere Karte wieder groß
      await klein.click();
      await expect(kopf).toHaveText(merke);
      // Bühne leeren
      await buehne.getByRole('button', { name: 'Bühne leeren' }).click();
      await expect(buehne).toContainText('dir Dinge');

      // Diagramm
      const dia = JSON.stringify({ titel: `Fokus ${lage}`, art: 'diagramm', form: 'balken', einheit: 'min', reihen: [{ name: 'Fokus', werte: [{ x: 'Mo', y: 50 }, { x: 'Di', y: 75 }, { x: 'Mi', y: 20 }] }, { name: 'Ziel', werte: [{ x: 'Mo', y: 60 }, { x: 'Di', y: 60 }, { x: 'Mi', y: 60 }] }] });
      await page.getByTestId('edge-feld').fill(`<<werkzeug zeigen ${dia}>>`);
      await page.getByTestId('edge-feld').press('Enter');
      await expect(buehne.getByRole('heading', { name: `Fokus ${lage}` })).toBeVisible({ timeout: 30_000 });
      await expect(buehne.locator('.edge-diagramm rect')).toHaveCount(6);
      await expect(buehne.locator('.edge-legende')).toContainText('Ziel');
      await foto(page, `e296-${design}-${lage}-diagramm`);
    });
  }
}
