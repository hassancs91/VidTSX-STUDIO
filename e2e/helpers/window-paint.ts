// After a test hides the main window and shows it again from the main
// process, Windows may not hand it the foreground (a background process may
// not take it; a real notification click would). Covered by other windows,
// Chromium then treats the page as hidden and paints no frames, and every
// Playwright click waits forever for the element to be "stable". This waits
// until the page paints again, raising the window when it does not.
import { expect, type ElectronApplication, type Page } from '@playwright/test';

/** One animation frame within `ms`: true when the page is painting. */
async function paints(page: Page, ms: number): Promise<boolean> {
  return page.evaluate(
    (wait) => new Promise<boolean>((resolve) => {
      const t = setTimeout(() => resolve(false), wait);
      requestAnimationFrame(() => requestAnimationFrame(() => {
        clearTimeout(t);
        resolve(document.visibilityState === 'visible');
      }));
    }),
    ms,
  );
}

/** Waits (up to 20 s) until the shown main window paints frames again. */
export async function untilPainting(app: ElectronApplication, page: Page): Promise<void> {
  await expect.poll(async () => {
    if (await paints(page, 1000)) return true;
    await app.evaluate(({ BrowserWindow }) => {
      for (const w of BrowserWindow.getAllWindows()) {
        if (!w.webContents.getURL().includes('index.html') || !w.isVisible()) continue;
        w.moveTop();
        w.focus();
        w.webContents.invalidate();
      }
    });
    return false;
  }, { timeout: 20_000, intervals: [100] }).toBe(true);
}
