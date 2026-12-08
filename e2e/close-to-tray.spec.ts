// App test for closing to the tray (T24). Starts the BUILT app on its own
// throwaway profile. The tray's menu cannot be clicked on the real taskbar,
// so VIDTSX_E2E_TRAY=1 exposes its model and actions (unpackaged builds only).
import { test, expect, type ElectronApplication, type Page } from '@playwright/test';
import { spawn } from 'node:child_process';
import { mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { launch, mainWindow, closeApp, callApi, listJobs, ROOT } from './helpers/app';

const TSX = `import React from 'react';
import { AbsoluteFill, interpolate, useCurrentFrame } from 'remotion';
export const compositionConfig = { id: 'tray-test', width: 640, height: 360, fps: 30, durationInFrames: 240 };
const Shot: React.FC = () => {
  const x = interpolate(useCurrentFrame(), [0, 239], [0, 600]);
  return <AbsoluteFill style={{ backgroundColor: '#123' }}><div style={{ position: 'absolute', left: x, width: 30, height: 30, background: '#e0a030' }} /></AbsoluteFill>;
};
export default Shot;
`;

interface TrayModel { tooltip: string; entries: Array<{ kind: string; id?: string; label?: string }> }

const trayModel = (app: ElectronApplication) =>
  app.evaluate(() => (globalThis as unknown as { __vidtsxTray: { model(): TrayModel | null } }).__vidtsxTray.model());
const trayNotices = (app: ElectronApplication) =>
  app.evaluate(() => (globalThis as unknown as { __vidtsxTray: { notices(): number } }).__vidtsxTray.notices());
const trayAct = (app: ElectronApplication, action: string) =>
  app.evaluate((_e, a) => (globalThis as unknown as { __vidtsxTray: { act(a: string): void } }).__vidtsxTray.act(a), action);
const closeWindow = (app: ElectronApplication) =>
  app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows().find((w) => w.webContents.getURL().includes('renderer/index.html'))?.close());
const windowVisible = (app: ElectronApplication) =>
  app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows().find((w) => w.webContents.getURL().includes('renderer/index.html'))?.isVisible() ?? null);
const statusLine = (model: TrayModel | null) => model?.entries.find((e) => e.kind === 'status')?.label;

function exited(app: ElectronApplication, ms: number): Promise<boolean> {
  const proc = app.process();
  if (proc.exitCode !== null) return Promise.resolve(true);
  return new Promise((resolve) => {
    const timer = setTimeout(() => resolve(false), ms);
    proc.once('exit', () => {
      clearTimeout(timer);
      resolve(true);
    });
  });
}

/** A second launch on the same profile, as a double-click would be. */
async function secondLaunch(profile: string): Promise<number | null> {
  const env = { ...process.env };
  delete env.ELECTRON_RUN_AS_NODE;
  delete env.ELECTRON_RENDERER_URL;
  const electronPath = require('electron') as unknown as string;
  const child = spawn(electronPath, [ROOT, `--user-data-dir=${profile}`], { cwd: ROOT, env, stdio: 'ignore' });
  return new Promise((resolve) => {
    const timer = setTimeout(() => {
      child.kill();
      resolve(null);
    }, 60_000);
    child.once('exit', (code) => {
      clearTimeout(timer);
      resolve(code);
    });
  });
}

/** The window is on screen (shown a moment after its page loads, when the splash goes). */
async function shown(app: ElectronApplication): Promise<Page> {
  const page = await mainWindow(app);
  await expect.poll(() => windowVisible(app), { timeout: 30_000 }).toBe(true);
  return page;
}

async function submit(page: Page, filePath: string, outputPath: string): Promise<string> {
  const res = await callApi<{ success: boolean; error?: string; job?: { id: string } }>(page, 'renderQueueSubmit', {
    filePath, fileName: 'tray-test.tsx', compositionId: 'tray-test', codec: 'h264', width: 640, height: 360, fps: 30,
    crf: 28, muted: true, scale: 1, everyNthFrame: 1, numberOfGifLoops: null, transparent: false, cpuUsage: null,
    gpuBackend: 'swangle', hardwareAcceleration: 'disable', outputPath,
  });
  expect(res.success, res.error).toBe(true);
  return (res.job as { id: string }).id;
}

test('setting off: closing the window quits the app as before', async () => {
  test.setTimeout(180_000);
  const profile = mkdtempSync(join(tmpdir(), 'vidtsx-tray-off-'));
  const app = await launch(profile, { VIDTSX_E2E_TRAY: '1' });
  try {
    const page = await shown(app);
    const res = await callApi<{ success: boolean; settings: { closeToTray: boolean } }>(page, 'backgroundSettingsGet');
    expect(res.settings.closeToTray).toBe(false);
    expect(await trayModel(app)).toBeNull();
    await closeWindow(app);
    expect(await exited(app, 30_000)).toBe(true);
  } finally {
    await closeApp(app).catch(() => undefined);
    rmSync(profile, { recursive: true, force: true });
  }
});

test('tray cannot be made: closing the window quits and the reason is logged', async () => {
  test.setTimeout(180_000);
  const profile = mkdtempSync(join(tmpdir(), 'vidtsx-tray-fail-'));
  const app = await launch(profile, { VIDTSX_E2E_TRAY: 'fail' });
  try {
    const page = await shown(app);
    const res = await callApi<{ success: boolean }>(page, 'backgroundSettingsSet', { closeToTray: true });
    expect(res.success).toBe(true);
    await closeWindow(app);
    expect(await exited(app, 30_000)).toBe(true);
    const logs = readdirSync(join(profile, 'logs')).map((f) => readFileSync(join(profile, 'logs', f), 'utf8')).join('\n');
    expect(logs).toContain('Could not create the tray icon, so closing the window will quit the app');
  } finally {
    await closeApp(app).catch(() => undefined);
    rmSync(profile, { recursive: true, force: true });
  }
});

test('setting on: close hides to the tray, the render finishes, tray menu, one notice, second launch reopens', async () => {
  test.setTimeout(400_000);
  const profile = mkdtempSync(join(tmpdir(), 'vidtsx-tray-on-'));
  const tsx = join(profile, 'tray-test.tsx');
  writeFileSync(tsx, TSX, 'utf8');
  const app = await launch(profile, { VIDTSX_E2E_TRAY: '1' });
  try {
    const page = await shown(app);

    // Turn it on in Settings by keyboard; the checkbox has its label.
    await page.getByTitle('Settings').filter({ visible: true }).first().click();
    const toggle = page.getByLabel('Keep running in the tray when I close the window');
    await expect(toggle).not.toBeChecked();
    await toggle.focus();
    await page.keyboard.press('Space');
    await expect(toggle).toBeChecked();
    await expect(toggle).toBeFocused();
    await expect.poll(async () => (await callApi<{ settings: { closeToTray: boolean } }>(page, 'backgroundSettingsGet')).settings.closeToTray).toBe(true);
    // A bad value from a caller is refused with a plain message and never saved.
    const bad = await callApi<{ success: boolean; error?: string }>(page, 'backgroundSettingsSet', { closeToTray: 'yes' });
    expect(bad).toMatchObject({ success: false, error: 'Keep running in the tray must be on or off.' });
    await page.keyboard.press('Escape');

    await expect.poll(() => trayModel(app)).not.toBeNull();
    const id = await submit(page, tsx, join(profile, 'out.mp4'));
    await expect.poll(async () => (await listJobs(page)).find((j) => j.id === id)?.status, { timeout: 60_000 }).toBe('rendering');
    await expect.poll(async () => statusLine(await trayModel(app))).toBe('1 rendering');

    // Close: hidden, still running, one notice.
    await closeWindow(app);
    await expect.poll(() => windowVisible(app)).toBe(false);
    expect(app.process().exitCode).toBeNull();
    expect(await trayNotices(app)).toBe(1);

    // Tray: pause and resume the queue.
    await trayAct(app, 'pause');
    await expect.poll(async () => statusLine(await trayModel(app))).toBe('Queue paused · 1 rendering');
    expect((await trayModel(app))?.entries.some((e) => e.id === 'resume')).toBe(true);
    await trayAct(app, 'resume');
    await expect.poll(async () => statusLine(await trayModel(app))).toBe('1 rendering');

    // The render finishes with the window hidden.
    await expect.poll(async () => (await listJobs(page)).find((j) => j.id === id)?.status, { timeout: 240_000, intervals: [1_000] }).toBe('done');
    await expect.poll(async () => statusLine(await trayModel(app))).toBe('Nothing rendering');

    // Tray Open shows the window; a second close shows no second notice.
    await trayAct(app, 'open');
    await expect.poll(() => windowVisible(app)).toBe(true);
    await closeWindow(app);
    await expect.poll(() => windowVisible(app)).toBe(false);
    expect(await trayNotices(app)).toBe(1);

    // A second launch opens the existing window and exits itself.
    const code = await secondLaunch(profile);
    expect(code).not.toBeNull();
    await expect.poll(() => windowVisible(app)).toBe(true);
    expect(app.process().exitCode).toBeNull();

    // Quit from the tray ends the app.
    await trayAct(app, 'quit');
    expect(await exited(app, 60_000)).toBe(true);
  } finally {
    await closeApp(app).catch(() => undefined);
    rmSync(profile, { recursive: true, force: true });
  }
});

/** Swap the Settings > Background read handler: slow, throwing, or the real one back. */
async function swapGet(app: ElectronApplication, mode: 'slow' | 'throw' | 'restore'): Promise<void> {
  await app.evaluate(({ ipcMain }, mode) => {
    const channel = 'background:settings:get';
    const g = globalThis as unknown as { __bgOrig?: (...a: unknown[]) => unknown };
    const handlers = (ipcMain as unknown as { _invokeHandlers: Map<string, (...a: unknown[]) => unknown> })._invokeHandlers;
    g.__bgOrig ??= handlers.get(channel);
    const orig = g.__bgOrig as (...a: unknown[]) => unknown;
    ipcMain.removeHandler(channel);
    if (mode === 'restore') ipcMain.handle(channel, orig as never);
    else if (mode === 'slow') ipcMain.handle(channel, async (...a: unknown[]) => { await new Promise((r) => setTimeout(r, 10_000)); return orig(...a); });
    else ipcMain.handle(channel, async () => { throw new Error('forced by the app test'); });
  }, mode);
}

test('Settings > Background shows its loading and error states, and Try again recovers', async () => {
  test.setTimeout(180_000);
  const profile = mkdtempSync(join(tmpdir(), 'vidtsx-tray-states-'));
  const app = await launch(profile, { VIDTSX_E2E_TRAY: '1' });
  try {
    const page = await shown(app);
    const openSettings = () => page.getByTitle('Settings').filter({ visible: true }).first().click();
    await swapGet(app, 'slow');
    await openSettings();
    await expect(page.locator('[data-background-settings="loading"]')).toContainText('Loading background settings');
    await page.keyboard.press('Escape');

    await swapGet(app, 'throw');
    await openSettings();
    const error = page.locator('[data-background-settings="error"]');
    await expect(error).toContainText('Could not read the background settings.');
    await expect(error).not.toContainText('forced');
    await swapGet(app, 'restore');
    await error.getByRole('button', { name: 'Try again' }).click();
    await expect(page.locator('[data-background-settings="ready"]')).toBeVisible();
  } finally {
    await closeApp(app).catch(() => undefined);
    rmSync(profile, { recursive: true, force: true });
  }
});
