// App test for Studio exports through the main-process queue (T09). Starts the
// BUILT app on its own throwaway profile with its own Studio root (never the
// user's projects), seeds a project around a generated clip, and queues
// exports with exactly what the Export dialog sends (studioExportPrepare, then
// renderQueueSubmit with the engine): one per export engine, a draft from the
// preview proxy, one whose output folder cannot be created, and one cancelled
// mid-render. Then Check A/V on a finished row, and no browser or ffmpeg left
// running after the cancel.
//
// The passthrough and shot-composite engines need the "GPU encoder" ffmpeg
// download. The test never downloads it: it copies an installed one into the
// throwaway profile (VIDTSX_TEST_FFMPEG_FULL_DIR, else the installed app's
// profile) and is skipped when none is on this machine.
import { test, expect, type Page } from '@playwright/test';
import { cpSync, existsSync, mkdirSync, mkdtempSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { launch, mainWindow, closeApp, openQueue, row, callApi, listJobs } from './helpers/app';
import { descendantProcessNames } from './helpers/processes';

const FFMPEG_EXTRACTED = 'ffmpeg-n8.1.2-50-g1a748fe2cd-win64-gpl-shared-8.1';
const FFMPEG_FULL_SOURCE =
  process.env.VIDTSX_TEST_FFMPEG_FULL_DIR ?? join(process.env.APPDATA ?? '', 'VidTSX Studio', 'ffmpeg-full');
const HAS_FFMPEG_FULL = existsSync(join(FFMPEG_FULL_SOURCE, FFMPEG_EXTRACTED, 'bin', 'ffmpeg.exe'));

const SECONDS = 6;

interface Project {
  id: string;
  assets: Array<{ id: string; kind: string; path: string; proxy?: { path: string; status: string } }>;
  timeline: { tracks: Array<{ id: string; kind: string; clips: unknown[] }> };
  settings: { width: number; height: number; fps: number };
}

interface Prepared {
  success: boolean;
  error?: string;
  entryPath?: string;
  compositionId?: string;
  width?: number;
  height?: number;
  fps?: number;
}

/** A clip with a test picture and a beeping tone, so Check A/V has something to measure. */
function makeSourceClip(ffmpeg: string, out: string, seconds: number): void {
  execFileSync(ffmpeg, [
    '-hide_banner', '-loglevel', 'error', '-y',
    '-f', 'lavfi', '-i', `testsrc2=size=640x360:rate=30:duration=${seconds}`,
    '-f', 'lavfi', '-i', `sine=frequency=440:beep_factor=4:duration=${seconds}`,
    '-c:v', 'libx264', '-pix_fmt', 'yuv420p', '-c:a', 'aac', '-shortest', out,
  ]);
}

/** Duration and stream kinds of a finished file, read with ffprobe. */
function probe(ffprobe: string, file: string): { seconds: number; streams: string[] } {
  const raw = execFileSync(ffprobe, ['-v', 'error', '-show_entries', 'format=duration:stream=codec_type', '-of', 'json', file], { encoding: 'utf8' });
  const parsed = JSON.parse(raw) as { format: { duration: string }; streams: Array<{ codec_type: string }> };
  return { seconds: Number(parsed.format.duration), streams: parsed.streams.map((s) => s.codec_type) };
}

function withClips(project: Project, assetId: string, copies: number): Project {
  const clips = Array.from({ length: copies }, (_, i) => ({
    id: `clip-${i}`, kind: 'video', assetId, timelineStart: i * SECONDS, duration: SECONDS, sourceIn: 0,
  }));
  return {
    ...project,
    timeline: { ...project.timeline, tracks: project.timeline.tracks.map((t) => (t.kind === 'video' ? { ...t, clips } : t)) },
  };
}

/** The Export dialog's confirm: prepare the entry, then queue it (EditorShell.handleExport). */
async function exportJob(
  page: Page,
  project: Project,
  opts: { engine: 'remotion' | 'passthrough' | 'shot-composite'; outputPath: string; source?: 'proxy' },
): Promise<string> {
  const prepared = await callApi<Prepared>(page, 'studioExportPrepare', { project, ...(opts.source ? { source: opts.source } : {}) });
  expect(prepared.success, prepared.error).toBe(true);
  const res = await callApi<{ success: boolean; error?: string; job?: { id: string } }>(page, 'renderQueueSubmit', {
    filePath: prepared.entryPath,
    fileName: opts.outputPath.split(/[/\\]/).pop(),
    compositionId: prepared.compositionId,
    codec: 'h264',
    width: prepared.width ?? project.settings.width,
    height: prepared.height ?? project.settings.height,
    fps: prepared.fps ?? project.settings.fps,
    outputPath: opts.outputPath,
    exportEngine: opts.engine,
    ...(opts.source ? { exportSource: opts.source } : {}),
  });
  expect(res.success, res.error).toBe(true);
  return (res.job as { id: string }).id;
}

/** Waits until the job has ended and returns it, so a failure shows the job's own error. */
async function ended(page: Page, id: string, timeout: number): Promise<{ status?: string; error?: string }> {
  let job: { status?: string; error?: string } = {};
  await expect
    .poll(async () => {
      job = (await listJobs(page)).find((j) => j.id === id) ?? {};
      return job.status === 'done' || job.status === 'error' || job.status === 'cancelled';
    }, { timeout, intervals: [1_000] })
    .toBe(true);
  return job;
}

async function statusOf(page: Page, id: string): Promise<string | undefined> {
  return (await listJobs(page)).find((j) => j.id === id)?.status;
}

test('Studio exports run from the main-process queue on every engine', async () => {
  test.skip(!HAS_FFMPEG_FULL, `needs the GPU encoder ffmpeg download at ${FFMPEG_FULL_SOURCE} (or VIDTSX_TEST_FFMPEG_FULL_DIR)`);
  test.setTimeout(900_000);
  const profile = mkdtempSync(join(tmpdir(), 'vidtsx-export-'));
  cpSync(FFMPEG_FULL_SOURCE, join(profile, 'ffmpeg-full'), { recursive: true });
  const bin = join(profile, 'ffmpeg-full', FFMPEG_EXTRACTED, 'bin');
  const ffprobe = join(bin, 'ffprobe.exe');
  const clip = join(profile, 'source.mp4');
  makeSourceClip(join(bin, 'ffmpeg.exe'), clip, SECONDS);
  const outDir = join(profile, 'exports');
  mkdirSync(outDir);
  const out = (name: string) => join(outDir, `${name}.mp4`);
  const blocker = join(profile, 'not-a-folder');
  writeFileSync(blocker, 'a file where the output folder should be');

  const app = await launch(profile);
  try {
    const page = await mainWindow(app);
    // Its own Studio root: the user's projects are never listed or touched.
    const root = await callApi<{ success: boolean; error?: string }>(page, 'studioRootSet', { root: join(profile, 'studio') });
    expect(root.success, root.error).toBe(true);
    const created = await callApi<{ success: boolean; error?: string; project?: Project }>(page, 'studioProjectCreate', {
      name: 'Export test', width: 640, height: 360, fps: 30,
    });
    expect(created.success, created.error).toBe(true);
    let project = created.project as Project;
    const imported = await callApi<{ success: boolean; error?: string; assets?: Project['assets'] }>(page, 'studioMediaImport', {
      projectId: project.id, filePaths: [clip],
    });
    expect(imported.success, imported.error).toBe(true);
    const asset = (imported.assets ?? [])[0];
    project = withClips({ ...project, assets: [asset] }, asset.id, 1);
    expect((await callApi<{ success: boolean }>(page, 'studioProjectSave', { project })).success).toBe(true);

    // The preview proxy, built the way the editor asks for it.
    let proxyPath: string | undefined;
    await expect
      .poll(async () => {
        const prep = await callApi<{ ready?: Array<{ kind: string; status: string; relPath?: string }> }>(page, 'studioMediaPrepare', {
          projectId: project.id, assets: [{ id: asset.id, kind: 'video', path: asset.path, hasAudio: true }],
        });
        proxyPath = prep.ready?.find((e) => e.kind === 'proxy' && e.status === 'ready')?.relPath;
        return proxyPath ?? null;
      }, { timeout: 180_000, intervals: [2_000] })
      .not.toBeNull();
    const withProxy: Project = { ...project, assets: [{ ...asset, proxy: { path: proxyPath as string, status: 'ready' } }] };

    // One export per engine, then a failure, a draft, and one to cancel.
    const engines = ['remotion', 'passthrough', 'shot-composite'] as const;
    const ids: Record<string, string> = {};
    for (const engine of engines) ids[engine] = await exportJob(page, project, { engine, outputPath: out(engine) });
    ids.bad = await exportJob(page, project, { engine: 'remotion', outputPath: join(blocker, 'sub', 'bad.mp4') });
    ids.draft = await exportJob(page, withProxy, { engine: 'remotion', outputPath: out('draft'), source: 'proxy' });
    ids.cancel = await exportJob(page, withClips(project, asset.id, 6), { engine: 'remotion', outputPath: out('cancel') });

    await openQueue(page);
    for (const key of [...engines, 'draft']) {
      const job = await ended(page, ids[key], 300_000);
      expect(job.status, `${key}: ${job.error ?? ''}`).toBe('done');
      await expect(row(page, ids[key])).toHaveAttribute('data-render-status', 'done');
    }
    await expect(row(page, ids.bad)).toHaveAttribute('data-render-status', 'error');

    // Every finished file plays: a video and a sound stream, the full length.
    for (const key of [...engines, 'draft']) {
      const file = out(key);
      expect(statSync(file).size, key).toBeGreaterThan(10_000);
      const info = probe(ffprobe, file);
      expect(info.streams, key).toEqual(expect.arrayContaining(['video', 'audio']));
      expect(Math.abs(info.seconds - SECONDS), `${key} lasts ${info.seconds}s`).toBeLessThan(0.2);
    }
    // The draft row says it was read from the proxies.
    expect((await listJobs(page)).find((j) => j.id === ids.draft)?.exportSource).toBe('proxy');

    // The bad output folder fails in plain words (no stack trace), and the next job ran.
    const bad = (await listJobs(page)).find((j) => j.id === ids.bad);
    expect(bad?.error ?? '').not.toMatch(/\n\s+at |Error:/);
    expect((bad?.error ?? '').length).toBeGreaterThan(0);
    await row(page, ids.bad).getByRole('button', { name: 'Details', exact: true }).click();
    await expect(row(page, ids.bad)).toContainText(bad?.error ?? '');

    // Cancel the long export mid-render: no browser or ffmpeg is left behind.
    await expect.poll(async () => {
      const job = (await listJobs(page)).find((j) => j.id === ids.cancel);
      return job?.status === 'rendering' && (job.progress ?? 0) > 2;
    }, { timeout: 240_000, intervals: [250] }).toBe(true);
    const cancelled = await callApi<{ success: boolean; error?: string }>(page, 'renderQueueCancel', { id: ids.cancel });
    expect(cancelled.success, cancelled.error).toBe(true);
    await expect.poll(() => statusOf(page, ids.cancel), { timeout: 30_000 }).toBe('cancelled');
    await expect
      .poll(() => descendantProcessNames(app.process().pid as number).filter((n) => /chrome-headless-shell|ffmpeg|ffprobe/i.test(n)), {
        timeout: 20_000, intervals: [1_000],
      })
      .toEqual([]);

    // Check A/V on a finished export row runs and shows its verdict.
    await row(page, ids.remotion).locator('[data-sync-check-button]').click();
    await expect(row(page, ids.remotion).locator('[data-sync-check-verdict]')).toBeVisible({ timeout: 180_000 });
  } finally {
    await closeApp(app);
    if (!process.env.VIDTSX_TEST_KEEP_PROFILE) rmSync(profile, { recursive: true, force: true, maxRetries: 5, retryDelay: 500 });
  }
});
