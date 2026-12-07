// T13 spike: can a running render be paused? Starts the BUILT app on its own
// throwaway profile and renders each job twice through the main-process queue:
// once straight through, once with its browser and ffmpeg processes suspended
// for PAUSE_SPIKE_MINUTES (default 10) at about a third of the way. Then the
// two files are compared (frame count + 20 sampled frames).
// Jobs: a 60-second 1080p TSX composition, and a Studio export (remotion engine).
//
//   npx electron-vite build   (once, so out/ is current)
//   npx playwright test -c scripts/pause-spike/playwright.config.ts
//
// Result: PAUSE_SPIKE_OUT (default .vidtsx-temp/pause-spike/result.json).
// Needs the "GPU encoder" ffmpeg download (copied, never downloaded), like e2e/studio-export.
import { test, expect, type Page } from '@playwright/test';
import { cpSync, existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { ROOT, launch, mainWindow, closeApp, callApi, listJobs, type QueueRow } from '../../e2e/helpers/app';
import { renderProcesses, suspend, resume } from './suspend';
import { compareRenders, type CompareResult } from './compare';

const FFMPEG_EXTRACTED = 'ffmpeg-n8.1.2-50-g1a748fe2cd-win64-gpl-shared-8.1';
const FFMPEG_FULL_SOURCE =
  process.env.VIDTSX_TEST_FFMPEG_FULL_DIR ?? join(process.env.APPDATA ?? '', 'VidTSX Studio', 'ffmpeg-full');
const PAUSE_MS = Number(process.env.PAUSE_SPIKE_MINUTES ?? '10') * 60_000;
const PAUSE_AT_PERCENT = 33;
/** Settings › render timeout for this run (default: the app's own, 600 s). */
const TIMEOUT_SECONDS = process.env.PAUSE_SPIKE_TIMEOUT_SECONDS ? Number(process.env.PAUSE_SPIKE_TIMEOUT_SECONDS) : undefined;
const OUT = process.env.PAUSE_SPIKE_OUT ?? join(ROOT, '.vidtsx-temp', 'pause-spike', 'result.json');
const STUDIO_SECONDS = 30;
/** Comma list of jobs to run (tsx-1080p-60s, studio-export); default both. */
const ONLY = (process.env.PAUSE_SPIKE_JOBS ?? '').split(',').filter(Boolean);

const TSX = `import React from 'react';
import { AbsoluteFill, interpolate, useCurrentFrame } from 'remotion';
export const compositionConfig = { id: 'pause-spike', width: 1920, height: 1080, fps: 30, durationInFrames: 1800 };
const Shot: React.FC = () => {
  const frame = useCurrentFrame();
  const x = interpolate(frame, [0, 1799], [0, 1700]);
  const hue = (frame * 3) % 360;
  return (
    <AbsoluteFill style={{ backgroundColor: 'hsl(' + hue + ', 40%, 20%)' }}>
      <div style={{ position: 'absolute', left: x, top: 200 + Math.sin(frame / 20) * 150, width: 200, height: 200, borderRadius: 40, background: '#2f9e8f', transform: 'rotate(' + frame + 'deg)' }} />
      <div style={{ position: 'absolute', left: 80, top: 800, fontSize: 140, color: 'white', fontFamily: 'Arial' }}>{'frame ' + frame}</div>
    </AbsoluteFill>
  );
};
export default Shot;
`;

interface PauseLog {
  suspendedAt: number;
  progressAtSuspend: number;
  framesAtSuspend?: number;
  processes: string[];
  suspendReply: string;
  polls: Array<{ atSec: number; status?: string; progress?: number; error?: string; unsuspended: string[] }>;
  resumeReply: string;
}

interface RunRecord {
  job: string;
  status?: string;
  error?: string;
  seconds: number;
  outputPath: string;
  pause?: PauseLog;
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
const jobOf = async (page: Page, id: string): Promise<QueueRow | undefined> => (await listJobs(page)).find((j) => j.id === id);

async function waitEnd(page: Page, id: string, timeoutMs: number): Promise<QueueRow | undefined> {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    const job = await jobOf(page, id);
    if (job && ['done', 'error', 'cancelled'].includes(job.status)) return job;
    await sleep(1_000);
  }
  return jobOf(page, id);
}

/** Suspend the render's processes at PAUSE_AT_PERCENT, hold for PAUSE_MS, resume. */
async function pauseMidway(page: Page, appPid: number, id: string): Promise<PauseLog> {
  let job: QueueRow | undefined;
  while (!job || job.status !== 'rendering' || (job.progress ?? 0) < PAUSE_AT_PERCENT) {
    await sleep(250);
    job = await jobOf(page, id);
    if (job && ['done', 'error', 'cancelled'].includes(job.status)) throw new Error(`ended before the pause: ${job.status} ${job.error ?? ''}`);
  }
  const procs = renderProcesses(appPid);
  const pids = procs.map((p) => p.ProcessId);
  const log: PauseLog = {
    suspendedAt: Date.now(),
    progressAtSuspend: job.progress ?? 0,
    processes: procs.map((p) => `${p.Name}:${p.ProcessId}`),
    suspendReply: suspend(pids),
    polls: [],
    resumeReply: '',
  };
  log.framesAtSuspend = (job as QueueRow & { framesRendered?: number }).framesRendered;
  const end = log.suspendedAt + PAUSE_MS;
  while (Date.now() < end) {
    await sleep(Math.min(30_000, end - Date.now()));
    const now = await jobOf(page, id);
    const unsuspended = renderProcesses(appPid).filter((p) => !pids.includes(p.ProcessId)).map((p) => `${p.Name}:${p.ProcessId}`);
    log.polls.push({ atSec: Math.round((Date.now() - log.suspendedAt) / 1000), status: now?.status, progress: now?.progress, error: now?.error, unsuspended });
  }
  log.resumeReply = resume(pids);
  return log;
}

async function runJob(page: Page, appPid: number, label: string, submit: () => Promise<string>, outputPath: string, pause: boolean): Promise<RunRecord> {
  const started = Date.now();
  const id = await submit();
  const pauseLog = pause ? await pauseMidway(page, appPid, id) : undefined;
  const job = await waitEnd(page, id, 40 * 60_000);
  return { job: label, status: job?.status, error: job?.error, seconds: Math.round((Date.now() - started) / 1000), outputPath, pause: pauseLog };
}

test('a running render paused for ten minutes matches an unpaused one', async () => {
  test.skip(!existsSync(join(FFMPEG_FULL_SOURCE, FFMPEG_EXTRACTED, 'bin', 'ffmpeg.exe')), 'needs the GPU encoder ffmpeg download');
  test.setTimeout(PAUSE_MS * 2 + 60 * 60_000);
  const profile = mkdtempSync(join(tmpdir(), 'vidtsx-pause-spike-'));
  cpSync(FFMPEG_FULL_SOURCE, join(profile, 'ffmpeg-full'), { recursive: true });
  const bin = join(profile, 'ffmpeg-full', FFMPEG_EXTRACTED, 'bin');
  const tools = { ffmpeg: join(bin, 'ffmpeg.exe'), ffprobe: join(bin, 'ffprobe.exe') };
  const tsx = join(profile, 'pause-spike.tsx');
  writeFileSync(tsx, TSX, 'utf8');
  const clip = join(profile, 'source.mp4');
  execFileSync(tools.ffmpeg, [
    '-hide_banner', '-loglevel', 'error', '-y',
    '-f', 'lavfi', '-i', `testsrc2=size=1920x1080:rate=30:duration=${STUDIO_SECONDS}`,
    '-f', 'lavfi', '-i', `sine=frequency=440:beep_factor=4:duration=${STUDIO_SECONDS}`,
    '-c:v', 'libx264', '-pix_fmt', 'yuv420p', '-c:a', 'aac', '-shortest', clip,
  ]);
  const outDir = join(profile, 'out');
  mkdirSync(outDir);

  const app = await launch(profile);
  const runs: RunRecord[] = [];
  const compares: Record<string, CompareResult> = {};
  try {
    const page = await mainWindow(app);
    const appPid = app.process().pid as number;
    if (TIMEOUT_SECONDS !== undefined) {
      expect((await callApi<{ success: boolean }>(page, 'settingsSetRenderTimeout', { seconds: TIMEOUT_SECONDS })).success).toBe(true);
    }

    const submitTsx = (outputPath: string) => async () => {
      const res = await callApi<{ success: boolean; error?: string; job?: { id: string } }>(page, 'renderQueueSubmit', {
        filePath: tsx, fileName: 'pause-spike.tsx', compositionId: 'pause-spike', codec: 'h264',
        width: 1920, height: 1080, fps: 30, crf: 23, muted: true, scale: 1, everyNthFrame: 1,
        numberOfGifLoops: null, transparent: false, cpuUsage: null, gpuBackend: 'swangle', hardwareAcceleration: 'disable', outputPath,
      });
      expect(res.success, res.error).toBe(true);
      return (res.job as { id: string }).id;
    };

    // A Studio project around the generated clip, exported the way the Export dialog does.
    expect((await callApi<{ success: boolean }>(page, 'studioRootSet', { root: join(profile, 'studio') })).success).toBe(true);
    const created = await callApi<{ success: boolean; error?: string; project?: Record<string, unknown> & { id: string; timeline: { tracks: Array<{ kind: string }> } } }>(page, 'studioProjectCreate', {
      name: 'Pause spike', width: 1920, height: 1080, fps: 30,
    });
    expect(created.success, created.error).toBe(true);
    const base = created.project as NonNullable<typeof created.project>;
    const imported = await callApi<{ success: boolean; error?: string; assets?: Array<{ id: string }> }>(page, 'studioMediaImport', { projectId: base.id, filePaths: [clip] });
    expect(imported.success, imported.error).toBe(true);
    const asset = (imported.assets ?? [])[0];
    const project = {
      ...base,
      assets: [asset],
      timeline: {
        ...base.timeline,
        tracks: base.timeline.tracks.map((t) => (t.kind === 'video'
          ? { ...t, clips: [{ id: 'clip-0', kind: 'video', assetId: asset.id, timelineStart: 0, duration: STUDIO_SECONDS, sourceIn: 0 }] }
          : t)),
      },
    };
    expect((await callApi<{ success: boolean }>(page, 'studioProjectSave', { project })).success).toBe(true);
    const submitStudio = (outputPath: string) => async () => {
      const prepared = await callApi<{ success: boolean; error?: string; entryPath?: string; compositionId?: string; width?: number; height?: number; fps?: number }>(page, 'studioExportPrepare', { project });
      expect(prepared.success, prepared.error).toBe(true);
      const res = await callApi<{ success: boolean; error?: string; job?: { id: string } }>(page, 'renderQueueSubmit', {
        filePath: prepared.entryPath, fileName: outputPath.split(/[/\\]/).pop(), compositionId: prepared.compositionId, codec: 'h264',
        width: prepared.width ?? 1920, height: prepared.height ?? 1080, fps: prepared.fps ?? 30, outputPath, exportEngine: 'remotion',
      });
      expect(res.success, res.error).toBe(true);
      return (res.job as { id: string }).id;
    };

    for (const [label, submit] of [['tsx-1080p-60s', submitTsx], ['studio-export', submitStudio]] as const) {
      if (ONLY.length > 0 && !ONLY.includes(label)) continue;
      const plain = join(outDir, `${label}-plain.mp4`);
      const paused = join(outDir, `${label}-paused.mp4`);
      runs.push(await runJob(page, appPid, `${label} plain`, submit(plain), plain, false));
      runs.push(await runJob(page, appPid, `${label} paused`, submit(paused), paused, true));
      if (existsSync(plain) && existsSync(paused)) compares[label] = compareRenders(tools, plain, paused, 30);
    }
  } finally {
    await closeApp(app);
    const logDir = join(profile, 'logs');
    const logLines = existsSync(logDir)
      ? readdirSync(logDir).flatMap((f) => readFileSync(join(logDir, f), 'utf8').split('\n')).filter((l) => /stall|timeout|exceeded/i.test(l))
      : [];
    mkdirSync(dirname(OUT), { recursive: true });
    writeFileSync(OUT, JSON.stringify({ pauseMinutes: PAUSE_MS / 60_000, timeoutSeconds: TIMEOUT_SECONDS ?? 600, runs, compares, logLines: logLines.slice(0, 50) }, null, 2));
    if (!process.env.VIDTSX_TEST_KEEP_PROFILE) rmSync(profile, { recursive: true, force: true, maxRetries: 5, retryDelay: 500 });
  }
  for (const [label, c] of Object.entries(compares)) expect(c.match, label).toBe(true);
  for (const r of runs) expect(r.status, `${r.job}: ${r.error ?? ''}`).toBe('done');
});
