// T10: an agent render is submitted by main and followed by main. Double
// requests make one job, the finished video is filed once, and a failed
// submit marks the job artifact failed with a plain reason. The queue is an
// in-memory fake; the artifact store and the library index are real.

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

describe('agent renders through the main-process queue', () => {
  it('submits under the job artifact id, files the video once, and tells the chat', async () => {
    await service.enqueueRender('lwh/test', 's-1', composition.id);
    const [job] = jobArtifacts();
    expect(queue.submits).toHaveLength(1);
    expect(queue.submits[0]).toMatchObject({ id: job.payload.jobId, source: 'agent', compositionId: 'Teaser', codec: 'h264' });
    expect(queue.submits[0].outputPath).toBe(path.join(libraryRoot, 'agents/test/s-1/teaser.mp4'));
    expect(events.some((e) => e.kind === 'job-request')).toBe(true);

    queue.move(job.payload.jobId, { status: 'rendering', progress: 20 });
    await settle();
    expect(store.get(job.id)?.kind === 'job' && (store.get(job.id) as typeof job).payload.status).toBe('running');

    await fs.mkdir(path.join(libraryRoot, 'agents/test/s-1'), { recursive: true });
    await fs.writeFile(path.join(libraryRoot, 'agents/test/s-1/teaser.mp4'), 'mp4');
    queue.move(job.payload.jobId, { status: 'done', progress: 100 });
    queue.move(job.payload.jobId, { status: 'done', progress: 100 }); // the same event again
    await settle();

    expect(videos()).toHaveLength(1);
    const done = store.get(job.id) as typeof job;
    expect(done.payload).toMatchObject({ status: 'completed', resultArtifactId: videos()[0].id });
    // The chat is told: the video artifact event and the job note.
    expect(events.some((e) => e.kind === 'artifact' && e.artifact.kind === 'video')).toBe(true);
    expect(send).toHaveBeenCalledWith(expect.objectContaining({ prompt: expect.stringContaining('finished: video artifact') }));
  });

  it('makes one job from a double click', async () => {
    await Promise.all([
      service.enqueueRender('lwh/test', 's-1', composition.id),
      service.enqueueRender('lwh/test', 's-1', composition.id),
    ]);
    await service.enqueueRender('lwh/test', 's-1', composition.id); // a retry while it is still open
    expect(jobArtifacts()).toHaveLength(1);
    expect(queue.jobs).toHaveLength(1);
  });

  it('marks the job failed with a plain reason when the queue refuses it', async () => {
    queue.refuse();
    await service.enqueueRender('lwh/test', 's-1', composition.id);
    const [job] = jobArtifacts();
    expect(job.payload.status).toBe('failed');
    expect(job.payload.error).toBe('The render could not be added to the queue. See the log for details.');
  });

  it('marks a cancelled render cancelled with its reason', async () => {
    await service.enqueueRender('lwh/test', 's-1', composition.id);
    const [job] = jobArtifacts();
    queue.move(job.payload.jobId, { status: 'cancelled' });
    await settle();
    expect((store.get(job.id) as typeof job).payload).toMatchObject({ status: 'cancelled', error: 'The render was cancelled.' });
    // A new render of the same composition is allowed once the first settled.
    await service.enqueueRender('lwh/test', 's-1', composition.id);
    expect(jobArtifacts()).toHaveLength(2);
  });
});
