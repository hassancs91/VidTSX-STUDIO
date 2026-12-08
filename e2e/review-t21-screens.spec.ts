// Review T21 (worker 34): the M3 screens opened in the BUILT app on its own
// throwaway profile. Each test is a finding, marked as an expected failure
// until its fix task lands (then the mark is removed and the test passes).
//   T110: Queue rows at the smallest window (800 x 600) squeeze the file name
//         to a few letters and the label line runs under the priority box.
//   T111: Enter in a Settings > Render queue field throws keyboard focus to
//         the page (the field is disabled while it saves).
//   T112: a still (PNG) is labelled "MP4" on its Queue row.
import { test, expect, type ElectronApplication, type Page } from '@playwright/test';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { launch, mainWindow, closeApp, killApp, callApi, listJobs, openQueue, row } from './helpers/app';

const TSX = `import React from 'react';
import { AbsoluteFill, useCurrentFrame } from 'remotion';
export const compositionConfig = { id: 'review-t21', width: 640, height: 360, fps: 30, durationInFrames: 1800 };
const Shot: React.FC = () => <AbsoluteFill style={{ backgroundColor: '#132', color: 'white', fontSize: 40 }}>{useCurrentFrame()}</AbsoluteFill>;
export default Shot;
`;

const LONG_NAME = 'a-quite-long-composition-file-name-for-the-queue-row.tsx';

async function submit(page: Page, filePath: string, outputPath: string, kind?: 'still'): Promise<string> {
  const res = await callApi<{ success: boolean; error?: string; job?: { id: string } }>(page, 'renderQueueSubmit', {
    filePath, fileName: kind ? 'still.tsx' : LONG_NAME, compositionId: 'review-t21', codec: 'h264', width: 640, height: 360, fps: 30,
    crf: 28, muted: true, scale: 1, everyNthFrame: 1, numberOfGifLoops: null, transparent: false, cpuUsage: null,
    gpuBackend: 'swangle', hardwareAcceleration: 'disable', outputPath, ...(kind ? { kind } : {}),
  });
  expect(res.success, res.error).toBe(true);
  return (res.job as { id: string }).id;
}

/** Shrink the main window as far as the app allows (its minimum size). */
async function smallest(app: ElectronApplication): Promise<void> {
  await app.evaluate(({ BrowserWindow }) => {
    const win = BrowserWindow.getAllWindows().find((w) => w.webContents.getURL().includes('renderer/index.html')) ?? BrowserWindow.getAllWindows()[0];
    win.unmaximize();
    win.setSize(200, 200);
  });
}

async function withApp(name: string, body: (app: ElectronApplication, page: Page, profile: string) => Promise<void>): Promise<void> {
  const profile = mkdtempSync(join(tmpdir(), `vidtsx-review-t21-${name}-`));
  const app = await launch(profile);
  try {
    const page = await mainWindow(app);
    await body(app, page, profile);
  } finally {
    // Cancel what is left so nothing renders while the app closes.
    try {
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

test('T110: at the smallest window a waiting Queue row keeps its file name readable and its label line clear of the priority box', async () => {
  test.fail(); // T110: today the name is ~30-55 px wide ("revi…") and "MP4 / 360p" runs under the priority box.
  test.setTimeout(240_000);
  await withApp('row', async (app, page, profile) => {
    const tsx = join(profile, 'review-t21.tsx');
    writeFileSync(tsx, TSX, 'utf8');
    await callApi(page, 'renderQueueLimitsSet', { heavyAtOnce: 1 });
    await submit(page, tsx, join(profile, 'a.mp4'));
    const waiting = await submit(page, tsx, join(profile, 'b.mp4'));
    await openQueue(page);
    await smallest(app);
    const r = row(page, waiting);
    await expect(r.locator('[data-queue-order]')).toBeVisible();
    await page.waitForTimeout(500);
    const boxes = await r.evaluate((el) => {
      const name = el.querySelector('.truncate') as HTMLElement;
      const meta = el.querySelector('[data-render-source]')?.parentElement as HTMLElement;
      const order = el.querySelector('[data-queue-order]') as HTMLElement;
      const box = (e: HTMLElement) => { const b = e.getBoundingClientRect(); return { left: b.left, right: b.right }; };
      return { nameWidth: name.getBoundingClientRect().width, metaRight: meta.scrollWidth + meta.getBoundingClientRect().left, order: box(order) };
    });
    // A name needs room for about 20 characters at 12 px.
    expect(boxes.nameWidth).toBeGreaterThanOrEqual(140);
    // The label line ("TSX Creator / Heavy / MP4 / 360p") ends before the priority box starts.
    expect(boxes.metaRight).toBeLessThanOrEqual(boxes.order.left);
  });
});

test('T111: Enter in a Settings > Render queue field keeps keyboard focus on that field, saved or refused', async () => {
  test.setTimeout(180_000);
  await withApp('focus', async (_app, page) => {
    await page.getByTitle('Settings').filter({ visible: true }).first().click();
    const field = page.getByLabel('Renders at once');
    await expect(field).toHaveValue('1');
    await field.focus();
    await field.fill('0');
    await page.keyboard.press('Enter');
    await expect(page.getByRole('alert').filter({ hasText: 'whole number from 1 to 8' })).toBeVisible();
    await expect(field).toBeFocused();
    // The refused field is marked invalid and read with its message.
    await expect(field).toHaveAttribute('aria-invalid', 'true');
    await expect(field).toHaveAccessibleDescription(/whole number from 1 to 8/);
    await field.fill('2');
    await page.keyboard.press('Enter');
    await expect.poll(async () => (await callApi<{ limits: { heavyAtOnce: number } }>(page, 'renderQueueLimitsGet')).limits.heavyAtOnce).toBe(2);
    await expect(field).toBeFocused();
    await expect(field).not.toHaveAttribute('aria-invalid', 'true');
  });
});

test('T112: a still on the Queue screen is labelled as a PNG, not MP4', async () => {
  test.setTimeout(180_000);
  await withApp('still', async (_app, page, profile) => {
    const tsx = join(profile, 'review-t21.tsx');
    writeFileSync(tsx, TSX, 'utf8');
    const id = await submit(page, tsx, join(profile, 'still.png'), 'still');
    const job = (await listJobs(page)).find((j) => j.id === id);
    expect(job?.outputPath).toMatch(/\.png$/i);
    await openQueue(page);
    const meta = row(page, id).locator('[data-render-source]').locator('..');
    await expect(meta).toBeVisible();
    await expect(meta).toContainText('PNG', { timeout: 5_000 });
    await expect(meta).not.toContainText('MP4');
  });
});
