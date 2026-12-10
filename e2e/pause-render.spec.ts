// App test for pausing a running render (T20). Starts the BUILT app on its own
// throwaway profile. A plain render first (the reference), then the same
// render paused from its Queue row: its processes are all suspended, use no
// CPU and its frame count stands still; Resume finishes it with the same
// frame count as the plain one. Start now on a waiting job pauses the running
// render and resumes it when the forced job is cancelled. Cancel while paused
// and a quit while paused leave no suspended process behind, and the quit job
// is back on the next launch.
// PAUSE_RENDER_SECONDS sets the pause length (default 15) and
// PAUSE_RENDER_TIMEOUT_SECONDS the Settings render timeout (default: the
// app's own). T20's long run: 360 s against a 60 s timeout, past the stall
// guard's five-minute threshold and six times the frame timeout.
import { test, expect, type Page } from '@playwright/test';
import { execFileSync } from 'node:child_process';
import { existsSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { launch, mainWindow, closeApp, killApp, callApi, listJobs, openQueue, row, ROOT } from './helpers/app';
import { processStates, renderPidsBelow } from './helpers/processes';

const FRAMES = 1800;
const PAUSE_MS = Number(process.env.PAUSE_RENDER_SECONDS ?? 15) * 1000;
const TIMEOUT_SECONDS = process.env.PAUSE_RENDER_TIMEOUT_SECONDS ? Number(process.env.PAUSE_RENDER_TIMEOUT_SECONDS) : undefined;
const FFPROBE = join(ROOT, 'node_modules', '@remotion', 'compositor-win32-x64-msvc', 'ffprobe.exe');

const TSX = `import React from 'react';
import { AbsoluteFill, interpolate, useCurrentFrame } from 'remotion';
export const compositionConfig = { id: 'pause-test', width: 640, height: 360, fps: 30, durationInFrames: ${FRAMES} };
const Shot: React.FC = () => {
  const frame = useCurrentFrame();
  const x = interpolate(frame, [0, ${FRAMES - 1}], [0, 600]);
  return <AbsoluteFill style={{ backgroundColor: '#132' }}><div style={{ position: 'absolute', left: x, top: 100, width: 40, height: 40, background: '#e05030' }} /><div style={{ color: 'white', fontSize: 40 }}>{frame}</div></AbsoluteFill>;
};
export default Shot;
`;

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

function frameCount(file: string): number {
  const out = execFileSync(FFPROBE, ['-v', 'error', '-count_frames', '-select_streams', 'v:0', '-show_entries', 'stream=nb_read_frames', '-of', 'csv=p=0', file], { encoding: 'utf8' });
  return Number(/\d+/.exec(out)?.[0] ?? 0);
}

async function submit(page: Page, filePath: string, outputPath: string): Promise<string> {
  const res = await callApi<{ success: boolean; error?: string; job?: { id: string } }>(page, 'renderQueueSubmit', {
    filePath, fileName: 'pause-test.tsx', compositionId: 'pause-test', codec: 'h264', width: 640, height: 360, fps: 30,
    crf: 28, muted: true, scale: 1, everyNthFrame: 1, numberOfGifLoops: null, transparent: false, cpuUsage: null,
    gpuBackend: 'swangle', hardwareAcceleration: 'disable', outputPath,
  });
  expect(res.success, res.error).toBe(true);
  return (res.job as { id: string }).id;
}

async function jobOf(page: Page, id: string) {
  return (await listJobs(page)).find((j) => j.id === id) as { status: string; progress: number; framesRendered?: number; runPaused?: boolean; restarts?: number } | undefined;
}

async function untilProgress(page: Page, id: string, min: number): Promise<void> {
  await expect.poll(async () => (await jobOf(page, id))?.progress ?? 0, { timeout: 180_000 }).toBeGreaterThanOrEqual(min);
}

async function pauseRow(page: Page, id: string): Promise<void> {
  await row(page, id).locator('[data-queue-pause-job]').click();
  await expect(row(page, id)).toHaveAttribute('data-render-paused', 'true', { timeout: 15_000 });
}

/** Render processes below the app, the browser's all suspended (polls: a
 *  suspend takes a moment). A suspended ffmpeg blocked on its pipe still
 *  reports its old wait reason, so ffmpeg is judged by its CPU time instead. */
async function expectAllSuspended(appPid: number): Promise<number[]> {
  let pids: number[] = [];
  await expect.poll(() => {
    pids = renderPidsBelow(appPid);
    const states = processStates(pids);
    if (process.env.PAUSE_RENDER_DEBUG) console.log(JSON.stringify(states));
    const browser = states.filter((s) => s.name === 'chrome-headless-shell');
    return browser.length > 0 && browser.every((s) => s.suspended);
  }, { timeout: 20_000 }).toBe(true);
  return pids;
}

function noneSuspended(pids: number[]): boolean {
  return processStates(pids).every((s) => !s.suspended);
}

test('pause and resume a running render; Start now pauses it; cancel and quit leave nothing suspended', async () => {
  test.setTimeout(900_000 + PAUSE_MS);
  const profile = mkdtempSync(join(tmpdir(), 'vidtsx-pause-'));
  const tsx = join(profile, 'pause-test.tsx');
  writeFileSync(tsx, TSX, 'utf8');
  let app = await launch(profile);
  try {
    let page = await mainWindow(app);
    const appPid = app.process().pid as number;
    if (TIMEOUT_SECONDS !== undefined) {
      expect((await callApi<{ success: boolean }>(page, 'settingsSetRenderTimeout', { seconds: TIMEOUT_SECONDS })).success).toBe(true);
    }

    // 1. The reference: the same render, never paused.
    const plainOut = join(profile, 'plain.mp4');
    const plain = await submit(page, tsx, plainOut);
    await expect.poll(async () => (await jobOf(page, plain))?.status, { timeout: 300_000 }).toBe('done');

    // 2. Pause from the row: every render process suspended, no CPU, no new frames.
    const pausedOut = join(profile, 'paused.mp4');
    const paused = await submit(page, tsx, pausedOut);
    const forced = await submit(page, tsx, join(profile, 'forced.mp4'));
    await openQueue(page);
    await untilProgress(page, paused, 15);
    await pauseRow(page, paused);
    await expect(row(page, paused)).toContainText('Paused at');
    const pids = await expectAllSuspended(appPid);
    const before = { frames: (await jobOf(page, paused))?.framesRendered, cpu: processStates(pids).reduce((n, s) => n + s.cpu, 0) };
    await sleep(PAUSE_MS);
    const after = { frames: (await jobOf(page, paused))?.framesRendered, cpu: processStates(pids).reduce((n, s) => n + s.cpu, 0) };
    expect(after.frames).toBe(before.frames);
    expect(after.cpu - before.cpu).toBeLessThan(0.05);
    expect((await jobOf(page, paused))?.status).toBe('rendering');

    // 3. Resume: the frames move again.
    await row(page, paused).locator('[data-queue-resume-job]').click();
    await expect(row(page, paused)).not.toHaveAttribute('data-render-paused', 'true', { timeout: 15_000 });
    expect(noneSuspended(pids)).toBe(true);
    await expect.poll(async () => (await jobOf(page, paused))?.framesRendered ?? 0, { timeout: 60_000 }).toBeGreaterThan(before.frames ?? 0);

    // 4. Start now on the waiting job pauses the running one; cancelling the forced job resumes it.
    await row(page, forced).locator('[data-queue-start-now]').click();
    await expect.poll(async () => (await jobOf(page, forced))?.status, { timeout: 15_000 }).toBe('rendering');
    await expect(row(page, paused)).toHaveAttribute('data-render-paused', 'true', { timeout: 15_000 });
    await untilProgress(page, forced, 3);
    await row(page, forced).getByRole('button', { name: 'Cancel' }).click();
    await expect(row(page, paused)).not.toHaveAttribute('data-render-paused', 'true', { timeout: 30_000 });

    // 5. The paused-and-resumed file has the reference's frame count.
    await expect.poll(async () => (await jobOf(page, paused))?.status, { timeout: 300_000 }).toBe('done');
    expect(existsSync(pausedOut)).toBe(true);
    const plainFrames = frameCount(plainOut);
    expect(plainFrames).toBe(FRAMES);
    expect(frameCount(pausedOut)).toBe(plainFrames);

    // 6. Cancel while paused: ends it, nothing stays suspended.
    const cancelled = await submit(page, tsx, join(profile, 'cancelled.mp4'));
    await untilProgress(page, cancelled, 10);
    await pauseRow(page, cancelled);
    const cancelPids = await expectAllSuspended(appPid);
    await row(page, cancelled).getByRole('button', { name: 'Cancel' }).click();
    await expect.poll(async () => (await jobOf(page, cancelled))?.status, { timeout: 15_000 }).toBe('cancelled');
    // Its processes end (a suspended one never would).
    await expect.poll(() => processStates(cancelPids).length, { timeout: 30_000 }).toBe(0);

    // 7. Quit while paused: nothing left suspended; the job is back on the next launch.
    const quit = await submit(page, tsx, join(profile, 'quit.mp4'));
    await untilProgress(page, quit, 10);
    await pauseRow(page, quit);
    const quitPids = await expectAllSuspended(appPid);
    await closeApp(app);
    await expect.poll(() => processStates(quitPids).length, { timeout: 30_000 }).toBe(0);
    app = await launch(profile);
    page = await mainWindow(app);
    await expect.poll(async () => (await jobOf(page, quit))?.status, { timeout: 60_000 }).toMatch(/^(queued|rendering)$/);
    expect((await jobOf(page, quit))?.restarts ?? 0).toBe(0);
    await callApi(page, 'renderQueueCancel', { id: quit });
  } finally {
    await closeApp(app);
    await killApp(app);
    if (!process.env.PAUSE_RENDER_DEBUG) rmSync(profile, { recursive: true, force: true, maxRetries: 5, retryDelay: 500 });
  }
});
