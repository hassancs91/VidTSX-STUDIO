// T139: an automated accessibility scan (axe-core through @axe-core/playwright)
// over the screens this release built or changed, in the BUILT app on its own
// throwaway profile at 1440 x 900: the Queue screen empty, with jobs, and with
// a command's approval prompt shown, and Settings > Render queue, Background
// and Outside access. A test fails on any serious or critical violation in
// what is visible (hidden screens stay mounted; axe skips what is not shown).
// Nothing is excluded: the older code axe flagged on these screens (sidebar and
// status bar contrast, unlabelled Settings fields, the modal's close button)
// was fixed with the scan. The first test also proves the scan catches a fault.
import { test, expect, type ElectronApplication, type Page } from '@playwright/test';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { launch, mainWindow, closeApp, killApp, callApi, listJobs, openQueue } from './helpers/app';
import { doorCall, openDoor, testPort } from './helpers/door';
import { AxeBuilder } from '@axe-core/playwright';

const TSX = `import React from 'react';
import { AbsoluteFill, useCurrentFrame } from 'remotion';
export const compositionConfig = { id: 'a11y-scan', width: 640, height: 360, fps: 30, durationInFrames: 1800 };
const Shot: React.FC = () => <AbsoluteFill style={{ backgroundColor: '#132', color: 'white', fontSize: 40 }}>{useCurrentFrame()}</AbsoluteFill>;
export default Shot;
`;

const SCRIPT = `console.log('ran ' + process.argv.slice(2).join(' '));\n`;

/** Serious and critical violations in what is shown, as "rule (impact): target - summary". */
async function seriousViolations(page: Page): Promise<string[]> {
  // Legacy mode: the default opens a blank page to merge frame results, which an
  // Electron window cannot do ("Target.createTarget: Not supported").
  const result = await new AxeBuilder({ page }).setLegacyMode(true).analyze();
  return result.violations
    .filter((v) => v.impact === 'serious' || v.impact === 'critical')
    .flatMap((v) => v.nodes.map((n) => `${v.id} (${v.impact}): ${n.target.join(' ')} - ${(n.failureSummary ?? '').replace(/\s+/g, ' ').slice(0, 200)}`));
}

/** The main window at the size the release screens were designed for. */
async function size1440(app: ElectronApplication): Promise<void> {
  await app.evaluate(({ BrowserWindow }) => {
    const win = BrowserWindow.getAllWindows().find((w) => w.webContents.getURL().includes('renderer/index.html')) ?? BrowserWindow.getAllWindows()[0];
    win.unmaximize();
    win.setContentSize(1440, 900);
  });
}

async function withApp(name: string, body: (app: ElectronApplication, page: Page, profile: string) => Promise<void>): Promise<void> {
  const profile = mkdtempSync(join(tmpdir(), `vidtsx-a11y-${name}-`));
  const app = await launch(profile);
  try {
    const page = await mainWindow(app);
    await size1440(app);
    await body(app, page, profile);
  } finally {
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

async function submitRender(page: Page, profile: string, out: string): Promise<string> {
  const filePath = join(profile, 'a11y-scan.tsx');
  writeFileSync(filePath, TSX, 'utf8');
  const res = await callApi<{ success: boolean; error?: string; job?: { id: string } }>(page, 'renderQueueSubmit', {
    filePath, fileName: 'a11y-scan.tsx', compositionId: 'a11y-scan', codec: 'h264', width: 640, height: 360, fps: 30,
    crf: 28, muted: true, scale: 1, everyNthFrame: 1, numberOfGifLoops: null, transparent: false, cpuUsage: null,
    gpuBackend: 'swangle', hardwareAcceleration: 'disable', outputPath: join(profile, out),
  });
  expect(res.success, res.error).toBe(true);
  return (res.job as { id: string }).id;
}

test('the empty Queue screen has no serious accessibility problems', async () => {
  await withApp('empty', async (_app, page) => {
    await openQueue(page);
    const empty = page.locator('[data-queue-state="empty"]').filter({ visible: true });
    await expect(empty).toBeVisible();
    expect(await seriousViolations(page)).toEqual([]);
    // Failure case: the scan does catch a problem. A field with no label and
    // faint text put on the screen are both reported.
    await empty.evaluate((el) => {
      const probe = document.createElement('div');
      probe.setAttribute('data-a11y-probe', '');
      probe.innerHTML = '<input type="text"><span style="color:#1a1d27;font-size:12px">faint</span>';
      el.appendChild(probe);
    });
    const found = await seriousViolations(page);
    expect(found.some((v) => v.startsWith('label (critical)'))).toBe(true);
    expect(found.some((v) => v.startsWith('color-contrast (serious)'))).toBe(true);
  });
});

test('the Queue screen with a rendering and a waiting job has no serious accessibility problems', async () => {
  test.setTimeout(240_000);
  await withApp('jobs', async (_app, page, profile) => {
    await callApi(page, 'renderQueueLimitsSet', { heavyAtOnce: 1 });
    const first = await submitRender(page, profile, 'a.mp4');
    const waiting = await submitRender(page, profile, 'b.mp4');
    await openQueue(page);
    await expect(page.locator(`[data-render-job="${first}"]`).filter({ visible: true })).toBeVisible();
    await expect(page.locator(`[data-render-job="${waiting}"]`).filter({ visible: true }).locator('[data-queue-order]')).toBeVisible();
    expect(await seriousViolations(page)).toEqual([]);
  });
});

test('the Queue screen with a command approval prompt has no serious accessibility problems', async () => {
  await withApp('ask', async (_app, page, profile) => {
    const proj = join(profile, 'proj');
    mkdirSync(proj, { recursive: true });
    writeFileSync(join(proj, 'job.mjs'), SCRIPT);
    const port = await testPort();
    const token = await openDoor(page, port);
    expect((await callApi<{ success: boolean }>(page, 'ownCommandsSet', { enabled: true, folders: [proj] })).success).toBe(true);
    for (const arg of ['FIRST', 'SECOND']) {
      const res = await doorCall(port, '/v1/commands', { token, body: { folder: proj, command: `"${process.execPath}" job.mjs ${arg}` } });
      expect(res.status).toBe(202);
    }
    await openQueue(page);
    const prompt = page.locator('section[data-command-ask]').filter({ visible: true });
    await expect(prompt).toContainText('1 of 2');
    await expect(prompt.locator('[data-command-approve]')).not.toHaveAttribute('aria-disabled', 'true');
    expect(await seriousViolations(page)).toEqual([]);
  });
});

test('Settings > Render queue, Background and Outside access have no serious accessibility problems', async () => {
  await withApp('settings', async (_app, page) => {
    await page.getByTitle('Settings').filter({ visible: true }).first().click();
    await expect(page.getByLabel('Renders at once')).toHaveValue('1');
    await expect(page.locator('[data-outside-access="ready"]').filter({ visible: true })).toBeVisible({ timeout: 15_000 });
    for (const heading of ['Render queue', 'Background', 'Outside access']) {
      const header = page.getByText(heading, { exact: true }).filter({ visible: true }).first();
      await header.scrollIntoViewIfNeeded();
      expect(await seriousViolations(page), `around "${heading}"`).toEqual([]);
    }
  });
});
