// Review T35, finding T125 (expected failure until fixed): after Show, Settings >
// Outside access draws the token in black on the dark surface (about 1.1:1),
// so the user cannot read the one value they came to copy. WCAG AA needs 4.5:1.
import { test, expect } from '@playwright/test';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { launch, mainWindow, closeApp, callApi } from './helpers/app';
import { testPort } from './helpers/door';

function luminance(rgb: string): number {
  const [r, g, b] = (rgb.match(/\d+(\.\d+)?/g) ?? ['0', '0', '0']).slice(0, 3).map((v) => {
    const c = Number(v) / 255;
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

test('the shown door token is readable (contrast at least 4.5:1)', async () => {
  test.fail(true, 'T125: the token is drawn in black on the dark surface');
  const profile = mkdtempSync(join(tmpdir(), 'vidtsx-door-contrast-'));
  const app = await launch(profile);
  try {
    const page = await mainWindow(app);
    await callApi(page, 'doorSet', { port: testPort(), enabled: true });
    await page.getByTitle('Settings').filter({ visible: true }).first().click();
    const row = page.locator('[data-outside-access="ready"]').filter({ visible: true });
    await expect(row).toBeVisible({ timeout: 15_000 });
    await row.locator('[data-outside-access-show]').click();
    const colors = await row.locator('[data-outside-access-token]').evaluate((el) => {
      let bg = 'rgba(0, 0, 0, 0)';
      let n: Element | null = el;
      while (n && (bg === 'rgba(0, 0, 0, 0)' || bg === 'transparent')) {
        bg = getComputedStyle(n).backgroundColor;
        n = n.parentElement;
      }
      return { fg: getComputedStyle(el).color, bg };
    });
    const [hi, lo] = [luminance(colors.fg), luminance(colors.bg)].sort((a, b) => b - a);
    expect((hi + 0.05) / (lo + 0.05)).toBeGreaterThanOrEqual(4.5);
  } finally {
    await closeApp(app);
    rmSync(profile, { recursive: true, force: true });
  }
});
