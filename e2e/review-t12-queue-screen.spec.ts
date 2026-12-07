// Review T12 (worker 26): three Queue-screen findings, each an expected failure
// until its fix task lands. Each test starts the BUILT app on its own
// throwaway profile.
// 1. A finished render is kept twice (its queue row and a render_history row)
//    and "cleared" lives in the window's localStorage. Clearing finished rows in
//    MAIN (any caller but the screen's own button: the tray, the door) leaves
//    them on the Queue screen as "Done" rows rebuilt from history.
// 2. A damaged render-queue database stops the whole app from opening: no
//    window, no message.
import { test, expect, type Page } from '@playwright/test';
import { mkdtempSync, rmSync, writeFileSync, mkdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { launch, mainWindow, closeApp, killApp, listJobs, openQueue, callApi, row } from './helpers/app';

const SHORT = `import React from 'react';
import { AbsoluteFill } from 'remotion';
export const compositionConfig = { id: 'clear-short', width: 320, height: 180, fps: 30, durationInFrames: 30 };
const Shot: React.FC = () => <AbsoluteFill style={{ backgroundColor: '#345' }} />;
export default Shot;
`;

async function submit(page: Page, filePath: string, outputPath: string): Promise<string> {
  const res = (await page.evaluate(
    async ({ filePath, outputPath }) => {
      const api = (window as unknown as { api: Record<string, (d?: unknown) => Promise<unknown>> }).api;
      return api.renderQueueSubmit({
        filePath, fileName: 'clear-short.tsx', compositionId: 'clear-short', codec: 'h264', width: 320, height: 180, fps: 30,
        crf: 28, muted: true, gpuBackend: 'swangle', hardwareAcceleration: 'disable', outputPath,
      });
    },
    { filePath, outputPath },
  )) as { success: boolean; job?: { id: string }; error?: string };
  expect(res.success, res.error).toBe(true);
  return res.job!.id;
}

test.fail('finished rows cleared in main leave the Queue screen too', async () => {
  test.setTimeout(300_000);
  const profile = mkdtempSync(join(tmpdir(), 'vidtsx-review-clear-'));
  const tsx = join(profile, 'clear-short.tsx');
  writeFileSync(tsx, SHORT, 'utf8');
  const app = await launch(profile);
  try {
    const page = await mainWindow(app);
    const id = await submit(page, tsx, join(profile, 'clear-short.mp4'));
    await expect.poll(async () => (await listJobs(page)).find((j) => j.id === id)?.status, { timeout: 180_000 }).toBe('done');
    await openQueue(page);
    await expect(row(page, id)).toHaveAttribute('data-render-status', 'done', { timeout: 15_000 });
    // Main clears finished rows (as the tray or the door will), not the button.
    await callApi(page, 'renderQueueClearFinished');
    expect(await listJobs(page)).toHaveLength(0);
    // Give the screen's history read time to land (it arrives after the queue list).
    await page.waitForTimeout(3_000);
    await expect(page.locator('[data-render-job]').filter({ visible: true })).toHaveCount(0);
    await expect(page.locator('[data-queue-state="empty"]').filter({ visible: true })).toBeVisible();
  } finally {
    await closeApp(app);
    await killApp(app);
    rmSync(profile, { recursive: true, force: true, maxRetries: 5, retryDelay: 500 });
  }
});

test.fail('a damaged render-queue database still lets the app open, and the Queue screen says it could not be read', async () => {
  test.setTimeout(300_000);
  const profile = mkdtempSync(join(tmpdir(), 'vidtsx-review-baddb-'));
  mkdirSync(join(profile, 'render-queue'), { recursive: true });
  writeFileSync(join(profile, 'render-queue', 'render.db'), 'this is not a database '.repeat(200), 'utf8');
  const app = await launch(profile);
  try {
    const page = await mainWindow(app); // today: "The main window never opened"
    await openQueue(page);
    await expect(page.locator('[data-queue-state="error"]').filter({ visible: true })).toBeVisible({ timeout: 15_000 });
  } finally {
    await closeApp(app);
    await killApp(app);
    rmSync(profile, { recursive: true, force: true, maxRetries: 5, retryDelay: 500 });
  }
});

// 3. The main window has no minimum size (0 x 0): dragged down to 200 x 200,
//    every screen is cut off. At 800 x 600 the Queue screen fits.
test.fail('the main window cannot be made smaller than 800 by 600', async () => {
  test.setTimeout(180_000);
  const profile = mkdtempSync(join(tmpdir(), 'vidtsx-review-minsize-'));
  const app = await launch(profile);
  try {
    await mainWindow(app);
    const size = await app.evaluate(({ BrowserWindow }) => {
      const win = BrowserWindow.getAllWindows().find((w) => w.webContents.getURL().includes('renderer/index.html')) ?? BrowserWindow.getAllWindows()[0];
      win.setSize(200, 200);
      return win.getSize();
    });
    expect(size[0]).toBeGreaterThanOrEqual(800);
    expect(size[1]).toBeGreaterThanOrEqual(600);
  } finally {
    await closeApp(app);
    await killApp(app);
    rmSync(profile, { recursive: true, force: true, maxRetries: 5, retryDelay: 500 });
  }
});
