// Review T21 (worker 36): the waiting-render notice on the TSX Creator and
// Studio screens, and the Queue screen's states, opened in the BUILT app on its
// own throwaway profile (its own Studio root: the user's projects are never
// opened). The two findings were expected failures until T114 and T115 fixed
// them; they now pass as plain tests.
//   T114: at the smallest window the TSX Creator's waiting notice and its
//         Start now sit outside the preview panel, cut off.
//   T115: when the Queue screen already shows rows and a re-read fails, it keeps
//         the old rows (a cancelled render still says rendering) and shows no error.
// Checked and holding (plain tests): the notice shows with Start now on both
// screens at 1440x900 and in Studio at the smallest window; the loading and
// error states of the Queue screen and the Settings > Render queue row, and
// that row's Try again.
import { test, expect, type ElectronApplication, type Page } from '@playwright/test';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { launch, mainWindow, closeApp, killApp, callApi, listJobs, openQueue } from './helpers/app';

const TSX = `import React from 'react';
import { AbsoluteFill, useCurrentFrame } from 'remotion';
export const compositionConfig = { id: 'notice', width: 640, height: 360, fps: 30, durationInFrames: 3600 };
const Shot: React.FC = () => <AbsoluteFill style={{ backgroundColor: '#132', color: 'white', fontSize: 40 }}>{useCurrentFrame()}</AbsoluteFill>;
export default Shot;
`;

async function contentSize(app: ElectronApplication, w: number, h: number): Promise<void> {
  await app.evaluate(({ BrowserWindow }, [w, h]) => {
    const win = BrowserWindow.getAllWindows().find((x) => x.webContents.getURL().includes('renderer/index.html')) ?? BrowserWindow.getAllWindows()[0];
    win.unmaximize();
    // Below the minimum size the window stops at its minimum (800 x 600).
    win.setContentSize(w, h);
  }, [w, h]);
  await new Promise((r) => setTimeout(r, 700));
}

async function submit(page: Page, filePath: string, compositionId: string, outputPath: string): Promise<string> {
  const res = await callApi<{ success: boolean; error?: string; job?: { id: string } }>(page, 'renderQueueSubmit', {
    filePath, fileName: 'v1.tsx', compositionId, codec: 'h264', width: 640, height: 360, fps: 30,
    crf: 28, muted: true, scale: 1, everyNthFrame: 1, numberOfGifLoops: null, transparent: false, cpuUsage: null,
    gpuBackend: 'swangle', hardwareAcceleration: 'disable', outputPath,
  });
  expect(res.success, res.error).toBe(true);
  return (res.job as { id: string }).id;
}

/** Swap one main-process handler: answer slowly, throw, return a refusal, or put the real one back. */
async function swapHandler(app: ElectronApplication, channel: string, mode: 'slow' | 'throw' | 'refuse' | 'restore'): Promise<void> {
  await app.evaluate(({ ipcMain }, { channel, mode }) => {
    const g = globalThis as unknown as { __reviewOrig?: Record<string, (...a: unknown[]) => unknown> };
    g.__reviewOrig ??= {};
    const handlers = (ipcMain as unknown as { _invokeHandlers: Map<string, (...a: unknown[]) => unknown> })._invokeHandlers;
    g.__reviewOrig[channel] ??= handlers.get(channel) as (...a: unknown[]) => unknown;
    const orig = g.__reviewOrig[channel];
    ipcMain.removeHandler(channel);
    if (mode === 'restore') ipcMain.handle(channel, orig as never);
    else if (mode === 'slow') ipcMain.handle(channel, async (...a: unknown[]) => { await new Promise((r) => setTimeout(r, 10_000)); return orig(...a); });
    else if (mode === 'throw') ipcMain.handle(channel, async () => { throw new Error('forced by the review test'); });
    else ipcMain.handle(channel, async () => ({ success: false, error: 'Could not read the render queue settings. See the log for details.' }));
  }, { channel, mode });
}

async function withApp(name: string, body: (app: ElectronApplication, page: Page, profile: string) => Promise<void>, seed?: (profile: string) => void): Promise<void> {
  const profile = mkdtempSync(join(tmpdir(), `vidtsx-review-t21n-${name}-`));
  seed?.(profile);
  const app = await launch(profile);
  try {
    await body(app, await mainWindow(app), profile);
  } finally {
    try {
      await swapHandler(app, 'render:queue:list', 'restore');
      const page = await mainWindow(app);
      for (const j of await listJobs(page)) if (j.status === 'queued' || j.status === 'rendering') await callApi(page, 'renderQueueCancel', { id: j.id });
    } catch {
      // The app is already gone.
    }
    await closeApp(app);
    await killApp(app);
    rmSync(profile, { recursive: true, force: true, maxRetries: 5, retryDelay: 500 });
  }
}

const notice = (page: Page) => page.locator('[data-waiting-render]').filter({ visible: true });

/** Where the notice's Start now sits against the toolbar row that holds it and the window. */
async function startNowBox(page: Page): Promise<{ right: number; barRight: number; viewport: number }> {
  return notice(page).first().evaluate((el) => {
    const bar = el.parentElement?.parentElement as HTMLElement;
    const btn = el.querySelector('[data-queue-start-now]') as HTMLElement;
    return { right: btn.getBoundingClientRect().right, barRight: bar.getBoundingClientRect().right, viewport: window.innerWidth };
  });
}

/** A TSX Creator project on disk and a render of it waiting behind another one. */
async function tsxProjectWaiting(app: ElectronApplication, page: Page, profile: string): Promise<void> {
  await callApi(page, 'renderQueueLimitsSet', { heavyAtOnce: 1 });
  await submit(page, join(profile, 'blocker.tsx'), 'notice', join(profile, 'blocker.mp4'));
  await contentSize(app, 1440, 900);
  await page.getByRole('button', { name: 'Motion', exact: true }).filter({ visible: true }).first().click();
  await page.getByText('notice-test').filter({ visible: true }).first().click();
  await expect(page.getByText('notice-test / v1.tsx').filter({ visible: true })).toBeVisible({ timeout: 15_000 });
  await submit(page, join(profile, 'projects', 'notice-test', 'v1.tsx'), 'notice', join(profile, 'waiting.mp4'));
  await expect(notice(page)).toBeVisible({ timeout: 10_000 });
  await expect(notice(page).getByRole('button', { name: 'Start now: v1.tsx' })).toBeAttached();
}

function seedTsx(profile: string): void {
  mkdirSync(join(profile, 'projects', 'notice-test'), { recursive: true });
  writeFileSync(join(profile, 'projects', 'notice-test', 'v1.tsx'), TSX, 'utf8');
  writeFileSync(join(profile, 'blocker.tsx'), TSX, 'utf8');
}

test('the TSX Creator shows the waiting notice with Start now at 1440x900', async () => {
  test.setTimeout(240_000);
  await withApp('tsx', async (app, page, profile) => {
    await tsxProjectWaiting(app, page, profile);
    await expect(notice(page)).toContainText('Waiting for a free place');
    const box = await startNowBox(page);
    expect(box.right).toBeLessThanOrEqual(Math.min(box.barRight, box.viewport));
  }, seedTsx);
});

test('T114: at the smallest window the TSX Creator keeps the waiting notice and Start now inside the preview panel', async () => {
  test.setTimeout(240_000);
  await withApp('tsx-small', async (app, page, profile) => {
    await tsxProjectWaiting(app, page, profile);
    await contentSize(app, 200, 200);
    const box = await startNowBox(page);
    // Measured on 714b4101: Start now ends at x=872 in a 788 px window, its toolbar ends at x=538.
    expect(box.right).toBeLessThanOrEqual(Math.min(box.barRight, box.viewport));
  }, seedTsx);
});

test('Studio shows the waiting notice with Start now at 1440x900 and at the smallest window', async () => {
  test.setTimeout(240_000);
  await withApp('studio', async (app, page, profile) => {
    writeFileSync(join(profile, 'blocker.tsx'), TSX, 'utf8');
    await callApi(page, 'renderQueueLimitsSet', { heavyAtOnce: 1 });
    await submit(page, join(profile, 'blocker.tsx'), 'notice', join(profile, 'blocker.mp4'));
    const root = await callApi<{ success: boolean; error?: string }>(page, 'studioRootSet', { root: join(profile, 'studio') });
    expect(root.success, root.error).toBe(true);
    const created = await callApi<{ success: boolean; error?: string; project?: { id: string } }>(page, 'studioProjectCreate', { name: 'Notice test', width: 640, height: 360, fps: 30 });
    expect(created.success, created.error).toBe(true);
    // Only the queue position matters here: the row never starts while the blocker runs.
    await submit(page, join(profile, 'blocker.tsx'), `studio-${created.project?.id}`, join(profile, 'studio.mp4'));
    await contentSize(app, 1440, 900);
    await page.getByRole('button', { name: 'Studio', exact: true }).filter({ visible: true }).first().click();
    await page.getByText('Notice test').filter({ visible: true }).first().click();
    await expect(notice(page)).toBeVisible({ timeout: 15_000 });
    await expect(notice(page)).toContainText('Waiting for a free place');
    for (const [w, h] of [[1440, 900], [200, 200]]) {
      await contentSize(app, w, h);
      const box = await startNowBox(page);
      expect(box.right).toBeLessThanOrEqual(Math.min(box.barRight, box.viewport));
    }
  });
});

test('the Queue screen and Settings > Render queue show their loading and error states, and Try again recovers', async () => {
  test.setTimeout(240_000);
  await withApp('states', async (app) => {
    let page = await mainWindow(app);
    await swapHandler(app, 'render:queue:list', 'slow');
    await swapHandler(app, 'render:queue:limits:get', 'slow');
    await page.reload();
    page = await mainWindow(app);
    await openQueue(page);
    await expect(page.locator('[data-queue-state="loading"]').filter({ visible: true })).toContainText('Loading the render queue');
    await page.getByTitle('Settings').filter({ visible: true }).first().click();
    await expect(page.locator('[data-render-queue-limits="loading"]')).toContainText('Loading render queue settings');
    await page.keyboard.press('Escape');

    await swapHandler(app, 'render:queue:list', 'throw');
    await swapHandler(app, 'render:queue:limits:get', 'refuse');
    await page.reload();
    page = await mainWindow(app);
    await openQueue(page);
    const queueError = page.locator('[data-queue-state="error"]').filter({ visible: true });
    await expect(queueError).toContainText('The render queue could not be read.');
    await expect(queueError).not.toContainText('forced');
    await page.getByTitle('Settings').filter({ visible: true }).first().click();
    const rowError = page.locator('[data-render-queue-limits="error"]');
    await expect(rowError).toContainText('Could not read the render queue settings.');
    await swapHandler(app, 'render:queue:limits:get', 'restore');
    await rowError.getByRole('button', { name: 'Try again' }).click();
    await expect(page.locator('[data-render-queue-limits="ready"]')).toBeVisible();
    await page.keyboard.press('Escape');

    // A thrown read (not a refusal) also lands on the plain message.
    await swapHandler(app, 'render:queue:limits:get', 'throw');
    await page.getByTitle('Settings').filter({ visible: true }).first().click();
    await expect(page.locator('[data-render-queue-limits="error"]')).toContainText('Could not read the render queue settings.');
    await expect(page.locator('[data-render-queue-limits="error"]')).not.toContainText('forced');
    await page.keyboard.press('Escape');

    await swapHandler(app, 'render:queue:list', 'restore');
    await queueError.getByRole('button', { name: 'Try again' }).click();
    await expect(page.locator('[data-queue-state="empty"]').filter({ visible: true })).toBeVisible();
  });
});

test('T115: when a re-read of a Queue screen with rows fails, it says so instead of showing the old rows as current', async () => {
  test.setTimeout(240_000);
  await withApp('stale', async (app, page, profile) => {
    writeFileSync(join(profile, 'blocker.tsx'), TSX, 'utf8');
    await callApi(page, 'renderQueueLimitsSet', { heavyAtOnce: 1 });
    const ids = [
      await submit(page, join(profile, 'blocker.tsx'), 'notice', join(profile, 'a.mp4')),
      await submit(page, join(profile, 'blocker.tsx'), 'notice', join(profile, 'b.mp4')),
    ];
    await openQueue(page);
    await expect(page.locator(`[data-render-job="${ids[1]}"]`).filter({ visible: true })).toHaveAttribute('data-render-status', 'queued');
    await swapHandler(app, 'render:queue:list', 'throw');
    for (const id of ids) expect((await callApi<{ success: boolean }>(page, 'renderQueueCancel', { id })).success).toBe(true);
    // Either the rows are gone from "queued"/"rendering", or the screen says it could not read the queue.
    await expect.poll(async () => page.evaluate(() => {
      const shown = [...document.querySelectorAll('[data-render-job]')].filter((e) => (e as HTMLElement).offsetParent !== null);
      const stale = shown.some((e) => ['queued', 'rendering'].includes(e.getAttribute('data-render-status') ?? ''));
      const told = [...document.querySelectorAll('[role=alert]')].some((e) => (e as HTMLElement).offsetParent !== null && /could not be read|could not read/i.test(e.textContent ?? ''));
      return !stale || told;
    }), { timeout: 10_000 }).toBe(true);
    // A good read clears the message and shows the rows as they are now.
    const stale = page.locator('[data-queue-stale]').filter({ visible: true });
    await expect(stale).not.toContainText('forced');
    await swapHandler(app, 'render:queue:list', 'restore');
    await stale.getByRole('button', { name: 'Try again' }).click();
    await expect(page.locator('[data-queue-stale]')).toHaveCount(0);
    await expect(page.locator(`[data-render-job="${ids[1]}"]`).filter({ visible: true })).toHaveAttribute('data-render-status', 'cancelled');
  });
});
