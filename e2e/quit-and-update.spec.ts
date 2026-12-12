// App test for quitting and updating while rendering (T26). Starts the BUILT
// app on its own throwaway profile. Native dialogs and the tray menu cannot be
// clicked by a test, so (unpackaged builds only) VIDTSX_E2E_QUIT_ANSWER answers
// the quit question and counts it, VIDTSX_E2E_TRAY=1 exposes the tray menu, and
// VIDTSX_E2E_UPDATE=ready pretends update 9.9.9 is downloaded; "installing" it
// writes a marker file and quits normally. Nothing is downloaded or installed.
import { test, expect, type ElectronApplication, type Page } from '@playwright/test';
import { existsSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { launch, mainWindow, closeApp, callApi, listJobs } from './helpers/app';

const TSX = `import React from 'react';
import { AbsoluteFill, interpolate, useCurrentFrame } from 'remotion';
export const compositionConfig = { id: 'quit-test', width: 640, height: 360, fps: 30, durationInFrames: 300 };
const Shot: React.FC = () => {
  const x = interpolate(useCurrentFrame(), [0, 299], [0, 600]);
  return <AbsoluteFill style={{ backgroundColor: '#213' }}><div style={{ position: 'absolute', left: x, width: 30, height: 30, background: '#30a0e0' }} /></AbsoluteFill>;
};
export default Shot;
`;

interface TrayModel { tooltip: string; entries: Array<{ kind: string; id?: string; label?: string }> }

const MAIN = 'renderer/index.html';
const trayModel = (app: ElectronApplication) =>
  app.evaluate(() => (globalThis as unknown as { __vidtsxTray: { model(): TrayModel | null } }).__vidtsxTray.model());
const trayAct = (app: ElectronApplication, action: string) =>
  app.evaluate((_e, a) => (globalThis as unknown as { __vidtsxTray: { act(a: string): void } }).__vidtsxTray.act(a), action);
const asks = (app: ElectronApplication) =>
  app.evaluate(() => (globalThis as unknown as { __vidtsxQuitAsk?: { asks: number } }).__vidtsxQuitAsk?.asks ?? 0);
const setAnswer = (app: ElectronApplication, answer: 'keep' | 'quit') =>
  app.evaluate((_e, a) => {
    process.env.VIDTSX_E2E_QUIT_ANSWER = a;
  }, answer);
const closeWindow = (app: ElectronApplication) =>
  app.evaluate(({ BrowserWindow }, url) => BrowserWindow.getAllWindows().find((w) => w.webContents.getURL().includes(url))?.close(), MAIN);
const windowVisible = (app: ElectronApplication) =>
  app.evaluate(({ BrowserWindow }, url) => BrowserWindow.getAllWindows().find((w) => w.webContents.getURL().includes(url))?.isVisible() ?? null, MAIN);
const quitApp = (app: ElectronApplication) => app.evaluate(({ app: a }) => a.quit());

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

async function shown(app: ElectronApplication): Promise<Page> {
  const page = await mainWindow(app);
  await expect.poll(() => windowVisible(app), { timeout: 30_000 }).toBe(true);
  return page;
}

async function startRender(page: Page, profile: string): Promise<string> {
  const tsx = join(profile, 'quit-test.tsx');
  writeFileSync(tsx, TSX, 'utf8');
  const res = await callApi<{ success: boolean; error?: string; job?: { id: string } }>(page, 'renderQueueSubmit', {
    filePath: tsx, fileName: 'quit-test.tsx', compositionId: 'quit-test', codec: 'h264', width: 640, height: 360, fps: 30,
    crf: 28, muted: true, scale: 1, everyNthFrame: 1, numberOfGifLoops: null, transparent: false, cpuUsage: null,
    gpuBackend: 'swangle', hardwareAcceleration: 'disable', outputPath: join(profile, 'out.mp4'),
  });
  expect(res.success, res.error).toBe(true);
  const id = (res.job as { id: string }).id;
  await expect.poll(async () => (await listJobs(page)).find((j) => j.id === id)?.status, { timeout: 60_000 }).toBe('rendering');
  return id;
}

/** Relaunch on the same profile: the job the quit put back runs to the end. */
async function relaunchRunsJob(profile: string, id: string): Promise<void> {
  const again = await launch(profile);
  try {
    const page = await shown(again);
    const job = (await listJobs(page)).find((j) => j.id === id);
    expect(job?.status === 'queued' || job?.status === 'rendering').toBe(true);
    await expect.poll(async () => (await listJobs(page)).find((j) => j.id === id)?.status, { timeout: 300_000, intervals: [1_000] }).toBe('done');
  } finally {
    await closeApp(again).catch(() => undefined);
  }
}

test('quit with nothing running quits at once, without asking', async () => {
  test.setTimeout(180_000);
  const profile = mkdtempSync(join(tmpdir(), 'vidtsx-quit-idle-'));
  const app = await launch(profile, { VIDTSX_E2E_QUIT_ANSWER: 'keep' });
  try {
    await shown(app);
    await quitApp(app);
    expect(await exited(app, 30_000)).toBe(true);
  } finally {
    await closeApp(app).catch(() => undefined);
    rmSync(profile, { recursive: true, force: true });
  }
});

test('quit with a render running asks: keep rendering cancels (window and tray), quit anyway quits and the render runs next launch', async () => {
  test.setTimeout(600_000);
  const profile = mkdtempSync(join(tmpdir(), 'vidtsx-quit-busy-'));
  const app = await launch(profile, { VIDTSX_E2E_QUIT_ANSWER: 'keep', VIDTSX_E2E_TRAY: '1' });
  try {
    const page = await shown(app);
    const id = await startRender(page, profile);

    // Window close: asked, "Keep rendering", the window stays and the render goes on.
    await closeWindow(app);
    await expect.poll(() => asks(app)).toBe(1);
    expect(await windowVisible(app)).toBe(true);
    expect(app.process().exitCode).toBeNull();

    // Tray Quit (tray on, window hidden): asked again, kept.
    expect((await callApi<{ success: boolean }>(page, 'backgroundSettingsSet', { closeToTray: true })).success).toBe(true);
    await expect.poll(() => trayModel(app)).not.toBeNull();
    await closeWindow(app);
    await expect.poll(() => windowVisible(app)).toBe(false);
    expect(await asks(app)).toBe(1); // hiding to the tray is not quitting
    await trayAct(app, 'quit');
    await expect.poll(() => asks(app)).toBe(2);
    await new Promise((r) => setTimeout(r, 2_000));
    expect(app.process().exitCode).toBeNull();
    expect((await listJobs(page)).find((j) => j.id === id)?.status).toBe('rendering');

    // "Quit anyway": the app quits by the normal sequence.
    await setAnswer(app, 'quit');
    await trayAct(app, 'quit');
    expect(await exited(app, 60_000)).toBe(true);

    await relaunchRunsJob(profile, id);
  } finally {
    await closeApp(app).catch(() => undefined);
    rmSync(profile, { recursive: true, force: true });
  }
});

test('a ready update shows in the tray, waits while a render runs, and Install now installs; the render runs next launch', async () => {
  test.setTimeout(600_000);
  const profile = mkdtempSync(join(tmpdir(), 'vidtsx-update-busy-'));
  const app = await launch(profile, { VIDTSX_E2E_UPDATE: 'ready', VIDTSX_E2E_TRAY: '1', VIDTSX_E2E_QUIT_ANSWER: 'keep' });
  try {
    const page = await shown(app);
    expect((await callApi<{ success: boolean }>(page, 'backgroundSettingsSet', { closeToTray: true })).success).toBe(true);
    await expect.poll(async () => (await trayModel(app))?.entries.find((e) => e.id === 'install-update')?.label, { timeout: 30_000 })
      .toBe('Restart to install update 9.9.9…');
    // A bad request is refused in plain words and installs nothing.
    const bad = await callApi<{ success: boolean; error?: string }>(page, 'updaterInstall', { force: 'yes' });
    expect(bad).toEqual({ success: false, error: '"Install now" must be yes or no.' });

    const id = await startRender(page, profile);
    await closeWindow(app);
    await expect.poll(() => windowVisible(app)).toBe(false);

    // The tray entry opens the window and the same confirm the app uses.
    await trayAct(app, 'install-update');
    await expect.poll(() => windowVisible(app)).toBe(true);
    const confirm = page.locator('[data-update-install-confirm]');
    await expect(confirm).toContainText('version 9.9.9');
    await confirm.getByRole('button', { name: 'Restart & install' }).click();

    // A render is running: the update waits, and a second step explains Install now.
    const busy = page.locator('[data-update-install-busy]');
    await expect(busy).toContainText('1 render in progress');
    await expect(busy).toContainText('queued renders start over after the update');
    await expect(busy).toContainText('a flow or Studio was making have to be started again');
    await busy.getByRole('button', { name: 'Wait' }).click();
    await expect(busy).toHaveCount(0);
    await new Promise((r) => setTimeout(r, 1_000));
    expect(app.process().exitCode).toBeNull();
    expect(existsSync(join(profile, 'e2e-update-installed.txt'))).toBe(false);
    expect((await listJobs(page)).find((j) => j.id === id)?.status).toBe('rendering');

    // Again from the tray, by keyboard this time: Restart & install, then Install now.
    await trayAct(app, 'install-update');
    await expect(confirm).toBeVisible();
    await confirm.getByRole('button', { name: 'Restart & install' }).focus();
    await page.keyboard.press('Enter');
    await expect(busy).toBeVisible();
    await busy.getByRole('button', { name: 'Install now' }).focus();
    await page.keyboard.press('Enter');
    // The install's quit never asks (the answer is still "keep").
    expect(await exited(app, 60_000)).toBe(true);
    expect(existsSync(join(profile, 'e2e-update-installed.txt'))).toBe(true);

    await relaunchRunsJob(profile, id);
  } finally {
    await closeApp(app).catch(() => undefined);
    rmSync(profile, { recursive: true, force: true });
  }
});
