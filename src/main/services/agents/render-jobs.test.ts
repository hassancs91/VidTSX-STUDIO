import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import fs from 'fs/promises';
import os from 'os';
import path from 'path';

let libraryRoot = '';
let sessionDir = '';

vi.mock('electron', () => ({
  app: {
    getPath: () => sessionDir,
    isPackaged: false,
    getAppPath: () => sessionDir,
    getVersion: () => '1.0.0',
  },
}));
// The library root is a temp folder per test; the index write is real, so the
// idempotency claim is tested against the actual store rather than a fake.
vi.mock('../library/library-paths', async () => {
  const actual = await vi.importActual<typeof import('../library/library-paths')>(
    '../library/library-paths',
  );
  return {
    ...actual,
    ensureLibraryRoot: async () => libraryRoot,
    resolveLibraryPath: (root: string, relPath: string) => path.join(root, relPath),
  };
});
// ffprobe is not available in a unit test, and its absence must not lose the
// artifact — the reconciler files with zero dimensions instead.
vi.mock('../frame-extractor', () => ({
  probeVideo: async () => {
    throw new Error('no ffprobe here');
  },
}));

import type { AgentArtifact, AgentRunEvent } from '../../../shared/types/agents';
import { AgentArtifactStore } from './artifact-store';
import type { AgentSessionContext } from './session-context';
import {
  applyRenderJobUpdate,
  buildQueueRequest,
  type RenderJobDeps,
} from './render-jobs';
import { createBrand } from '../library/brand-store';
import { loadIndex } from '../library/library-store';

const OUT_REL = 'agents/motion-post/session/render.mp4';

let store: AgentArtifactStore;
let events: AgentRunEvent[];
let notes: string[];
let deps: RenderJobDeps;

async function seedJob(outputRelPath?: string): Promise<AgentArtifact> {
  const job = await store.add(
    { kind: 'job', title: 'Render — Teaser', payload: { jobId: 'job-1', job: 'render', status: 'pending' } },
    { tool: 'render_composition', callId: 'call-1' },
  );
  if (outputRelPath) await store.patchPayload(job.id, { outputRelPath });
  return job;
}

async function writeOutput(): Promise<void> {
  const abs = path.join(libraryRoot, OUT_REL);
  await fs.mkdir(path.dirname(abs), { recursive: true });
  await fs.writeFile(abs, 'not really an mp4', 'utf-8');
}

beforeEach(async () => {
  libraryRoot = await fs.mkdtemp(path.join(os.tmpdir(), 'agent-render-lib-'));
  sessionDir = await fs.mkdtemp(path.join(os.tmpdir(), 'agent-render-session-'));
  store = await AgentArtifactStore.open(sessionDir);
  events = [];
  notes = [];
  deps = {
    sessionId: 's-1',
    store,
    filing: {},
    emit: (event) => events.push(event),
    onSettled: (note) => notes.push(note),
  };
});

afterEach(async () => {
  await fs.rm(libraryRoot, { recursive: true, force: true });
  await fs.rm(sessionDir, { recursive: true, force: true });
});

describe('applyRenderJobUpdate', () => {
  it('records progress without filing anything', async () => {
    const job = await seedJob(OUT_REL);
    await applyRenderJobUpdate(deps, { artifactId: job.id, status: 'running', progress: 40 });

    const updated = store.get(job.id);
    expect(updated?.kind === 'job' && updated.payload.status).toBe('running');
    expect(updated?.kind === 'job' && updated.payload.progress).toBe(40);
    expect(store.list().filter((a) => a.kind === 'video')).toHaveLength(0);
  });

  it('files the output and links it back into the job', async () => {
    const job = await seedJob(OUT_REL);
    await writeOutput();
    await applyRenderJobUpdate(deps, { artifactId: job.id, status: 'completed' });

    const video = store.list().find((a) => a.kind === 'video');
    expect(video?.kind === 'video' && video.payload.relPath).toBe(OUT_REL);
    const updated = store.get(job.id);
    expect(updated?.kind === 'job' && updated.payload.resultArtifactId).toBe(video?.id);
    expect(notes[0]).toContain(`finished: video artifact ${video?.id}`);
  });

  it('is idempotent — a second completion adds no second video', async () => {
    const job = await seedJob(OUT_REL);
    await writeOutput();
    await applyRenderJobUpdate(deps, { artifactId: job.id, status: 'completed' });
    await applyRenderJobUpdate(deps, { artifactId: job.id, status: 'completed' });

    expect(store.list().filter((a) => a.kind === 'video')).toHaveLength(1);
  });

  it('fails a job whose queue said "done" with no file behind it', async () => {
    const job = await seedJob(OUT_REL);
    await applyRenderJobUpdate(deps, { artifactId: job.id, status: 'completed' });

    const updated = store.get(job.id);
    expect(updated?.kind === 'job' && updated.payload.status).toBe('failed');
    expect(store.list().filter((a) => a.kind === 'video')).toHaveLength(0);
  });

  it('files the video with the session brand as its tag', async () => {
    const brand = await createBrand(libraryRoot, {
      name: 'Acme',
      palette: { primary: '#112233', secondary: '#445566', background: '#000000', text: '#ffffff', accent: '#ff0000' },
      fonts: { display: 'Inter' },
    });
    const job = await seedJob(OUT_REL);
    await writeOutput();
    await applyRenderJobUpdate({ ...deps, filing: { brandId: brand.id } }, { artifactId: job.id, status: 'completed' });

    const entry = (await loadIndex(libraryRoot)).entries.find((e) => e.relPath === OUT_REL);
    expect(entry?.brandId).toBe(brand.id);
    expect(entry?.origin).toBe('generated');
  });

  it('reports a failure with its reason', async () => {
    const job = await seedJob(OUT_REL);
    await applyRenderJobUpdate(deps, { artifactId: job.id, status: 'failed', error: 'out of memory' });

    expect(notes[0]).toContain('out of memory');
    expect(events.some((e) => e.kind === 'artifact-updated')).toBe(true);
  });
});

describe('a cancel the user asked for', () => {
  // Cancelling from the stage reports twice: the queue marks the row cancelled,
  // and main then reports the render's own completion, which failed because it
  // was cancelled. Proved in the real app 2026-09-08 — the card read
  // "Failed | renderMedia() got cancelled" one beat after the user pressed
  // Cancel.
  it("is not overwritten by the cancellation's own error", async () => {
    const job = await seedJob(OUT_REL);
    await applyRenderJobUpdate(deps, { artifactId: job.id, status: 'running', progress: 30 });
    await applyRenderJobUpdate(deps, { artifactId: job.id, status: 'cancelled' });
    await applyRenderJobUpdate(deps, {
      artifactId: job.id,
      status: 'failed',
      error: 'renderMedia() got cancelled',
    });

    const after = store.get(job.id)!;
    expect(after.kind).toBe('job');
    if (after.kind !== 'job') return;
    expect(after.payload.status).toBe('cancelled');
    expect(after.payload.error).toBeUndefined();
    // One settle note, not two.
    expect(notes.filter((n) => n.includes('cancelled'))).toHaveLength(1);
    expect(notes.filter((n) => n.includes('failed'))).toHaveLength(0);
  });

  it('still lets a retried job come back to life', async () => {
    // `retryJob` reuses the row, so failed → running → completed must keep
    // working; only `cancelled` refuses a later `failed`.
    const job = await seedJob(OUT_REL);
    await applyRenderJobUpdate(deps, { artifactId: job.id, status: 'failed', error: 'boom' });
    await applyRenderJobUpdate(deps, { artifactId: job.id, status: 'running', progress: 10 });
    const after = store.get(job.id)!;
    if (after.kind !== 'job') throw new Error('not a job');
    expect(after.payload.status).toBe('running');
  });
});

describe('buildQueueRequest', () => {
  it('completes the tool half-request with both paths and stamps the artifact', async () => {
    const composition = await store.add(
      {
        kind: 'composition',
        title: 'Teaser',
        payload: {
          relPath: 'compositions/teaser.tsx',
          config: { id: 'Teaser', durationInFrames: 90, fps: 30, width: 1080, height: 1920 },
        },
      },
      { tool: 'generate_composition', callId: 'call-0' },
    );
    const job = await seedJob();
    const ctx = {
      session: { id: 's-1', libraryFolder: 'agents/motion-post/session' },
      store,
      workspaceDir: path.join(sessionDir, 'work'),
    } as unknown as AgentSessionContext;

    const request = await buildQueueRequest(ctx, {
      artifactId: job.id,
      jobId: 'job-1',
      job: 'render',
      compositionArtifactId: composition.id,
      config: composition.kind === 'composition' ? composition.payload.config : undefined,
      outputName: 'render',
    });

    expect(request?.tsxPath).toBe(path.join(sessionDir, 'work', 'compositions/teaser.tsx'));
    expect(request?.outputPath).toBe(path.join(libraryRoot, OUT_REL));
    // Stamped so a session can reconcile even when the queue row is gone.
    const updated = store.get(job.id);
    expect(updated?.kind === 'job' && updated.payload.outputRelPath).toBe(OUT_REL);
    expect(updated?.kind === 'job' && updated.payload.compositionArtifactId).toBe(composition.id);

    // A second render of the same composition never overwrites the first file.
    await writeOutput();
    const second = await buildQueueRequest(ctx, {
      artifactId: job.id,
      jobId: 'job-2',
      job: 'render',
      compositionArtifactId: composition.id,
      outputName: 'render',
    });
    expect(second?.outputPath).toBe(path.join(libraryRoot, 'agents/motion-post/session/render-2.mp4'));
  });

  it('refuses a request that does not name a composition', async () => {
    const job = await seedJob();
    const ctx = {
      session: { id: 's-1' },
      store,
      workspaceDir: sessionDir,
    } as unknown as AgentSessionContext;

    await expect(
      buildQueueRequest(ctx, { artifactId: job.id, jobId: 'job-1', job: 'render' }),
    ).resolves.toBeNull();
  });
});
