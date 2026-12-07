// Review T12 (worker 26): an agent render that failed (or was cancelled) and
// is then retried from the Queue screen renders again, but main stopped
// following it at the failure: the video is never filed and the chat keeps
// "failed". Before 1.6 the window reported the retry and it was filed.

import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import fs from 'fs/promises';
import os from 'os';
import path from 'path';

let libraryRoot = '';
let sessionDir = '';

vi.mock('electron', () => ({
  app: { getPath: () => sessionDir, isPackaged: false, getAppPath: () => sessionDir, getVersion: () => '1.0.0' },
}));
vi.mock('./agent-runner', () => ({ AgentRunner: class { isRunning = () => false; } }));
vi.mock('../library/library-paths', async () => {
  const actual = await vi.importActual<typeof import('../library/library-paths')>('../library/library-paths');
  return {
    ...actual,
    ensureLibraryRoot: async () => libraryRoot,
    resolveLibraryPath: (root: string, relPath: string) => path.join(root, relPath),
  };
});
vi.mock('../frame-extractor', () => ({
  probeVideo: async () => ({ duration: 2, width: 64, height: 64 }),
}));

import type { AgentArtifact, AgentRunEvent, AgentSession } from '../../../shared/types/agents';
import type { RenderQueueJob, RenderQueueSubmitRequest } from '../../../shared/ipc/types';
import { AgentArtifactStore } from './artifact-store';
import type { AgentSessionContext } from './session-context';
import type { RenderQueuePort } from './render-queue-port';

const { AgentService } = await import('./agent-service');

let store: AgentArtifactStore;
let composition: AgentArtifact;
let queue: ReturnType<typeof fakeQueue>;
let service: InstanceType<typeof AgentService>;
let events: AgentRunEvent[];
let send: ReturnType<typeof vi.fn>;

function fakeQueue() {
  const jobs: RenderQueueJob[] = [];
  const listeners = new Set<(jobs: RenderQueueJob[]) => void>();
  const submits: RenderQueueSubmitRequest[] = [];
  let refuse = false;
  const port: RenderQueuePort = {
    async submit(req) {
      submits.push(req);
      if (refuse) throw new Error('database is locked');
      const known = jobs.find((j) => j.id === req.id);
      if (known) return known;
      const job = { ...req, id: req.id ?? 'x', status: 'queued', progress: 0, createdAt: 1 } as RenderQueueJob;
      jobs.push(job);
      return job;
    },
    list: async () => [...jobs],
    subscribe: async (fn) => {
      listeners.add(fn);
      return () => listeners.delete(fn);
    },
  };
  return {
    port,
    jobs,
    submits,
    refuse: () => {
      refuse = true;
    },
    move(id: string, patch: Partial<RenderQueueJob>) {
      const i = jobs.findIndex((j) => j.id === id);
      jobs[i] = { ...jobs[i], ...patch };
      for (const l of listeners) l([...jobs]);
    },
  };
}

const jobArtifacts = () => store.list().filter((a): a is Extract<AgentArtifact, { kind: 'job' }> => a.kind === 'job');
const videos = () => store.list().filter((a) => a.kind === 'video');

async function settle(): Promise<void> {
  for (let i = 0; i < 20; i += 1) await new Promise((r) => setTimeout(r, 5));
}

beforeEach(async () => {
  libraryRoot = await fs.mkdtemp(path.join(os.tmpdir(), 'agent-svc-render-lib-'));
  sessionDir = await fs.mkdtemp(path.join(os.tmpdir(), 'agent-svc-render-session-'));
  store = await AgentArtifactStore.open(sessionDir);
  composition = await store.add(
    {
      kind: 'composition',
      title: 'Teaser',
      payload: { relPath: 'compositions/teaser.tsx', config: { id: 'Teaser', durationInFrames: 60, fps: 30, width: 640, height: 360 } },
    },
    { tool: 'generate_composition', callId: 'c0' },
  );
  queue = fakeQueue();
  service = new AgentService(queue.port);
  const ctx = {
    agent: {},
    session: { id: 's-1', agentId: 'lwh/test', libraryFolder: 'agents/test/s-1' } as AgentSession,
    store,
    workspaceDir: path.join(sessionDir, 'work'),
  } as unknown as AgentSessionContext;
  (service as unknown as { context: () => Promise<AgentSessionContext> }).context = async () => ctx;
  send = vi.fn(async () => ({ success: true, toolsAvailable: true }));
  (service as unknown as { send: typeof send }).send = send;
  events = [];
  service.onEvent((e) => events.push(e));
});

afterEach(async () => {
  await fs.rm(libraryRoot, { recursive: true, force: true });
  await fs.rm(sessionDir, { recursive: true, force: true });
});

describe('an agent render retried from the Queue screen (review T12)', () => {
  it.fails('is filed in the library and the job artifact completes', async () => {
    await service.enqueueRender('lwh/test', 's-1', composition.id);
    const [job] = jobArtifacts();
    queue.move(job.payload.jobId, { status: 'rendering', progress: 30 });
    queue.move(job.payload.jobId, { status: 'error', error: 'Bundling failed' });
    await settle();
    expect((store.get(job.id) as typeof job).payload.status).toBe('failed');

    // The user presses Retry on the row: same id, runs again and finishes.
    queue.move(job.payload.jobId, { status: 'queued', progress: 0, error: undefined });
    queue.move(job.payload.jobId, { status: 'rendering', progress: 10 });
    await fs.mkdir(path.join(libraryRoot, 'agents/test/s-1'), { recursive: true });
    await fs.writeFile(path.join(libraryRoot, 'agents/test/s-1/teaser.mp4'), 'mp4');
    queue.move(job.payload.jobId, { status: 'done', progress: 100 });
    await settle();

    expect(videos()).toHaveLength(1);
    expect((store.get(job.id) as typeof job).payload).toMatchObject({ status: 'completed', resultArtifactId: videos()[0].id });
  });
});
