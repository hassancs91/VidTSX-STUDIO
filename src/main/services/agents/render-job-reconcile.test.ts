// Session open settles open render jobs against the main-process queue (T10).
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import fs from 'fs/promises';
import os from 'os';
import path from 'path';

let libraryRoot = '';
let sessionDir = '';

vi.mock('electron', () => ({
  app: { getPath: () => sessionDir, isPackaged: false, getAppPath: () => sessionDir, getVersion: () => '1.0.0' },
}));
vi.mock('../library/library-paths', async () => {
  const actual = await vi.importActual<typeof import('../library/library-paths')>('../library/library-paths');
  return {
    ...actual,
    ensureLibraryRoot: async () => libraryRoot,
    resolveLibraryPath: (root: string, relPath: string) => path.join(root, relPath),
  };
});
vi.mock('../frame-extractor', () => ({
  probeVideo: async () => {
    throw new Error('no ffprobe here');
  },
}));

import type { AgentArtifact } from '../../../shared/types/agents';
import type { RenderQueueJob } from '../../../shared/ipc/types';
import { AgentArtifactStore } from './artifact-store';
import type { RenderJobDeps } from './render-jobs';
import { NEVER_QUEUED, openRenderJobFor, reconcileSessionRenderJobs } from './render-job-reconcile';
import { REMOVED_FROM_QUEUE } from './render-job-follow';

const OUT_REL = 'agents/a/s/render.mp4';
let store: AgentArtifactStore;
let deps: RenderJobDeps;
let notes: string[];

function row(status: RenderQueueJob['status'], extra: Partial<RenderQueueJob> = {}): RenderQueueJob {
  return { id: 'job-1', fileName: 'x.tsx', filePath: 'x.tsx', compositionId: 'X', codec: 'h264', width: 2, height: 2, fps: 30, status, progress: 0, createdAt: 1, ...extra } as RenderQueueJob;
}

async function seedJob(outputRelPath?: string): Promise<AgentArtifact> {
  const job = await store.add(
    { kind: 'job', title: 'Render — Teaser', payload: { jobId: 'job-1', job: 'render', status: 'running', compositionArtifactId: 'composition-1' } },
    { tool: 'render_composition', callId: 'c' },
  );
  if (outputRelPath) await store.patchPayload(job.id, { outputRelPath });
  return job;
}

async function writeOutput(): Promise<void> {
  const abs = path.join(libraryRoot, OUT_REL);
  await fs.mkdir(path.dirname(abs), { recursive: true });
  await fs.writeFile(abs, 'not really an mp4', 'utf-8');
}

const statusOf = (id: string) => {
  const a = store.get(id);
  return a?.kind === 'job' ? a.payload : undefined;
};

beforeEach(async () => {
  libraryRoot = await fs.mkdtemp(path.join(os.tmpdir(), 'agent-reconcile-lib-'));
  sessionDir = await fs.mkdtemp(path.join(os.tmpdir(), 'agent-reconcile-session-'));
  store = await AgentArtifactStore.open(sessionDir);
  notes = [];
  deps = { sessionId: 's', store, filing: {}, emit: () => {}, onSettled: (n) => notes.push(n) };
});

afterEach(async () => {
  await fs.rm(libraryRoot, { recursive: true, force: true });
  await fs.rm(sessionDir, { recursive: true, force: true });
});

describe('reconcileSessionRenderJobs', () => {
  it('files a render that finished while the session was closed', async () => {
    const job = await seedJob(OUT_REL);
    await writeOutput();
    const live = await reconcileSessionRenderJobs(deps, [row('done', { progress: 100 })]);

    expect(live).toHaveLength(0);
    expect(statusOf(job.id)?.status).toBe('completed');
    expect(store.list().filter((a) => a.kind === 'video')).toHaveLength(1);
    // Opening the session again files nothing twice.
    await reconcileSessionRenderJobs(deps, [row('done', { progress: 100 })]);
    expect(store.list().filter((a) => a.kind === 'video')).toHaveLength(1);
  });

  it('hands back a job still rendering so it can be followed', async () => {
    const job = await seedJob(OUT_REL);
    const live = await reconcileSessionRenderJobs(deps, [row('rendering', { progress: 40 })]);
    expect(live.map((a) => a.id)).toEqual([job.id]);
    expect(statusOf(job.id)?.status).toBe('running');
  });

  it('marks a render that failed meanwhile failed with its reason', async () => {
    const job = await seedJob(OUT_REL);
    await reconcileSessionRenderJobs(deps, [row('error', { error: 'Out of disk space.' })]);
    expect(statusOf(job.id)).toMatchObject({ status: 'failed', error: 'Out of disk space.' });
    expect(notes[0]).toContain('Out of disk space.');
  });

  it('marks a cancelled render cancelled', async () => {
    const job = await seedJob(OUT_REL);
    await reconcileSessionRenderJobs(deps, [row('cancelled')]);
    expect(statusOf(job.id)?.status).toBe('cancelled');
  });

  it('files a cleared row whose file is on disk', async () => {
    const job = await seedJob(OUT_REL);
    await writeOutput();
    await reconcileSessionRenderJobs(deps, []);
    expect(statusOf(job.id)?.status).toBe('completed');
  });

  it('fails a cleared row with no file, instead of leaving it running for good', async () => {
    const job = await seedJob(OUT_REL);
    await reconcileSessionRenderJobs(deps, []);
    expect(statusOf(job.id)).toMatchObject({ status: 'failed', error: REMOVED_FROM_QUEUE });
  });

  it('fails a job that never reached the queue', async () => {
    const job = await seedJob();
    await reconcileSessionRenderJobs(deps, []);
    expect(statusOf(job.id)).toMatchObject({ status: 'failed', error: NEVER_QUEUED });
  });
});

describe('reconcileSessionRenderJobs after a Retry from the Queue screen (T94)', () => {
  it('files a failed render that was retried and finished while the session was closed', async () => {
    const job = await seedJob(OUT_REL);
    await reconcileSessionRenderJobs(deps, [row('error', { error: 'Bundling failed' })]);
    expect(statusOf(job.id)?.status).toBe('failed');
    await writeOutput();
    const live = await reconcileSessionRenderJobs(deps, [row('done', { progress: 100 })]);
    expect(live).toHaveLength(0);
    expect(statusOf(job.id)).toMatchObject({ status: 'completed' });
    expect(statusOf(job.id)?.resultArtifactId).toBe(store.list().find((a) => a.kind === 'video')?.id);
    expect(store.list().filter((a) => a.kind === 'video')).toHaveLength(1);
  });

  it('hands back a failed job whose row is still in the queue, unchanged, so a later Retry is heard', async () => {
    const job = await seedJob(OUT_REL);
    await reconcileSessionRenderJobs(deps, [row('error', { error: 'Bundling failed' })]);
    notes = [];
    const live = await reconcileSessionRenderJobs(deps, [row('error', { error: 'Bundling failed' })]);
    expect(live.map((a) => a.id)).toEqual([job.id]);
    expect(notes).toEqual([]);
  });

  it('marks a retried job running again without the old reason', async () => {
    const job = await seedJob(OUT_REL);
    await reconcileSessionRenderJobs(deps, [row('error', { error: 'Bundling failed' })]);
    await reconcileSessionRenderJobs(deps, [row('rendering', { progress: 5 })]);
    expect(statusOf(job.id)?.status).toBe('running');
    expect(statusOf(job.id)?.error).toBeUndefined();
  });

  it('leaves a failed job alone once its row is gone', async () => {
    const job = await seedJob(OUT_REL);
    await reconcileSessionRenderJobs(deps, [row('error', { error: 'Out of disk space.' })]);
    notes = [];
    expect(await reconcileSessionRenderJobs(deps, [])).toHaveLength(0);
    expect(statusOf(job.id)).toMatchObject({ status: 'failed', error: 'Out of disk space.' });
    expect(notes).toEqual([]);
  });
});

describe('openRenderJobFor', () => {
  it('finds the open job of a composition and ignores settled ones', async () => {
    const job = await seedJob(OUT_REL);
    expect(openRenderJobFor(store.list(), 'composition-1')?.id).toBe(job.id);
    await store.patchPayload(job.id, { status: 'failed' });
    expect(openRenderJobFor(store.list(), 'composition-1')).toBeUndefined();
  });
});
