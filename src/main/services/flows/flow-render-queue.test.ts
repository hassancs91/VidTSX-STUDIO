// T22: a flow's render is a job in the app's one render queue. The real
// runner, registry and remotion-render wiring run against a FAKE queue (the
// queue service's `runQueuedWork` routed into `runInQueue` over a port the
// test drives) and a fake engine body. What this proves: the job is submitted
// as a heavy render labelled with the flow's name and run, the flow waits
// while the job waits, and done / failed / cancelled-from-the-queue each end
// the step the right way.

import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import fs from 'fs/promises';
import os from 'os';
import path from 'path';
import type { FlowDoc, FlowRunDoc, FlowRunEvent } from '../../../shared/types/flows';
import type { RenderQueueJob } from '../../../shared/ipc/types';

let root = '';
let libraryRoot = '';

vi.mock('electron', () => ({
  app: { getPath: () => root, isPackaged: false, getAppPath: () => root, getVersion: () => '1.0.0' },
}));
vi.mock('../../utils/paths', () => ({
  getAssetsDir: () => root,
  getRemotionBinariesDir: () => null,
  getAppRoot: () => root,
  getProjectsDir: () => path.join(root, 'projects'),
}));
vi.mock('../library/library-paths', async () => {
  const actual = await vi.importActual<typeof import('../library/library-paths')>('../library/library-paths');
  return {
    ...actual,
    ensureLibraryRoot: async () => libraryRoot,
    getLibraryRoot: () => libraryRoot,
    resolveLibraryPath: (r: string, rel: string) => path.join(r, rel),
  };
});
vi.mock('../frame-extractor', () => ({ probeVideo: async () => ({ duration: 6, width: 1920, height: 1080, fps: 30 }) }));
vi.mock('../../ipc/llm-handlers', () => ({
  runLlmGenerate: async (req: { prompt: string }) => ({ success: true, text: `SCRIPT for ${req.prompt}` }),
}));
vi.mock('../module-server', () => ({
  ensureModuleServer: async () => 4001,
  getModuleServerBaseUrl: () => 'http://localhost:4001',
  storeTranspileResult: () => 'http://localhost:4001/modules/h1.js',
}));
vi.mock('../tsx-transpiler', () => ({
  transpileTsxSource: async () => ({
    success: true, code: 'js', hash: 'h1', componentName: 'Main',
    config: { id: 'main', durationInFrames: 180, fps: 30, width: 1920, height: 1080 },
  }),
}));
vi.mock('../settings', async () => {
  const actual = await vi.importActual<typeof import('../settings')>('../settings');
  return {
    ...actual,
    getLlmProviders: async () => ({ providers: [], activeProvider: undefined }),
    getRenderTimeoutSeconds: async () => 30,
    getRenderDefaultGpuBackend: async () => 'auto',
    getRenderDefaultHardwareAcceleration: async () => 'disable',
  };
});

interface FakeRow { job: RenderQueueJob }
const rows = new Map<string, FakeRow>();
const listeners = new Set<() => void>();
const notify = () => { for (const l of [...listeners]) l(); };
let engineBehaviour: 'ok' | 'fail' = 'ok';

vi.mock('../render-queue', async () => {
  const { runInQueue } = await import('../render-queue/queued-work');
  return {
    runQueuedWork: (spec: unknown, body: unknown, opts: unknown) =>
      runInQueue(
        {
          submit: (job) => { rows.set(job.id, { job }); notify(); },
          cancel: (id) => { cancelFromQueue(id); },
          get: (id) => rows.get(id)?.job ?? null,
          subscribe: (fn) => { listeners.add(fn); return () => listeners.delete(fn); },
        },
        spec as never,
        body as never,
        opts as never,
      ),
  };
});
// The engine body the queue would run: bundling and Remotion faked.
vi.mock('../remotion-bundler', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../remotion-bundler')>()),
  bundleComposition: async () => ({ success: true, serveUrl: 'http://localhost:3100/b', compositions: [{ id: 'main', width: 1920, height: 1080, fps: 30, durationInFrames: 180 }] }),
}));
vi.mock('../tsx-builder/version-assets', () => ({ withVersionAssets: async () => undefined }));
vi.mock('../remotion-renderer', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../remotion-renderer')>()),
  cancelRender: () => true,
  renderComposition: async (
    o: { outputPath: string },
    _p: unknown,
    done: (c: { success: boolean; error?: string }) => void,
  ) => {
    if (engineBehaviour === 'fail') return done({ success: false, error: 'Chromium crashed' });
    await fs.mkdir(path.dirname(o.outputPath), { recursive: true });
    await fs.writeFile(o.outputPath, 'mp4');
    done({ success: true });
  },
}));

function cancelFromQueue(id: string): void {
  const row = rows.get(id);
  if (!row) return;
  row.job = { ...row.job, status: 'cancelled' };
  cancelAttached(id);
  notify();
}

/** The fake queue starts a job: runs its body in its slot and records the end. */
async function startJob(id: string): Promise<void> {
  const row = rows.get(id) as FakeRow;
  row.job = { ...row.job, status: 'rendering' };
  const sink = { progress: () => {}, encoderResolved: () => {}, thumbnailReady: () => {} };
  const outcome = await runAttachedJob(row.job, sink);
  if (row.job.status === 'cancelled') return notify();
  row.job = { ...row.job, status: outcome.success ? 'done' : 'error', ...(outcome.error ? { error: outcome.error } : {}) };
  notify();
}

async function waitForJob(): Promise<RenderQueueJob> {
  while (rows.size === 0) await new Promise((res) => setTimeout(res, 10));
  return [...rows.values()][0].job;
}

const { getNode } = await import('../agents/tools/registry');
const { invokeTool } = await import('../agents/tools/invoke-tool');
const { openRunArtifacts, readRunDoc, writeRunDoc } = await import('./flow-run-store');
const { settleJob } = await import('./flow-jobs');
const { FlowRunner } = await import('./flow-runner');
const { setBuildEngineForTests } = await import('../agents/tools/composition-build');
const { fakeBuildEngine } = await import('../agents/tools/test-build-engine');
const { runAttachedJob, cancelAttached } = await import('../render-queue/attached-jobs');
let engine = fakeBuildEngine();


const ALL = { imageProvider: true, videoProvider: true, audioProvider: true };

const doc: FlowDoc = {
  formatVersion: 2,
  id: '01J8Z3M9K2N4P5Q6R7S8T9V0EX',
  name: 'Explainer test',
  description: '',
  params: [{ id: 'topic', label: 'Topic', kind: 'prompt', bind: [{ nodeId: 'n-topic', key: 'prompt' }] }],
  graph: {
    nodes: [
      { id: 'n-topic', toolId: 'input_text', position: { x: 0, y: 0 }, config: { prompt: '' }, pause: false },
      { id: 'n-script', toolId: 'generate_text', position: { x: 1, y: 0 }, config: { promptPrefix: 'Script:', modelMode: 'default' }, pause: false },
      { id: 'n-compose', toolId: 'generate_composition', position: { x: 2, y: 0 }, config: { title: 'Explainer', durationSeconds: 6 }, pause: false },
      { id: 'n-render', toolId: 'render_composition', position: { x: 3, y: 0 }, config: { name: 'explainer' }, pause: false },
      { id: 'n-save', toolId: 'save_to_library', position: { x: 4, y: 0 }, config: { folder: 'generated/explainers' }, pause: false },
    ],
    edges: [
      { id: 'e1', source: 'n-topic', sourceHandle: 'text', target: 'n-script', targetHandle: 'prompt' },
      { id: 'e2', source: 'n-script', sourceHandle: 'text', target: 'n-compose', targetHandle: 'brief' },
      { id: 'e3', source: 'n-compose', sourceHandle: 'composition', target: 'n-render', targetHandle: 'composition' },
      { id: 'e4', source: 'n-render', sourceHandle: 'video', target: 'n-save', targetHandle: 'video' },
    ],
    viewport: { x: 0, y: 0, zoom: 1 },
  },
  outputs: [{ nodeId: 'n-render', handle: 'video', label: 'Video' }],
  origin: null,
};

function runner(emit: (event: FlowRunEvent) => void = () => {}) {
  return new FlowRunner({
    registry: { getNode },
    capabilities: async () => ALL,
    invoke: invokeTool,
    store: {
      runDir: (flowId, runId) => path.join(root, 'flows', flowId, 'runs', runId),
      writeDoc: writeRunDoc,
      readDoc: readRunDoc,
      openArtifacts: openRunArtifacts,
      persistSummary: async () => {},
    },
    settleJob,
    emit,
  });
}

const base = { doc, mode: 'unattended' as const, params: { topic: 'flows' }, flowVersion: '1', libraryFolder: 'flows/explainer-test' };

async function run(runId: string): Promise<FlowRunDoc> {
  return (await readRunDoc(path.join(root, 'flows', doc.id, 'runs', runId))) as FlowRunDoc;
}

beforeEach(async () => {
  root = await fs.mkdtemp(path.join(os.tmpdir(), 'flow-render-queue-'));
  libraryRoot = path.join(root, 'assets');
  await fs.mkdir(libraryRoot, { recursive: true });
  rows.clear();
  listeners.clear();
  engineBehaviour = 'ok';
  engine = fakeBuildEngine();
  setBuildEngineForTests(engine);
});

afterEach(async () => {
  setBuildEngineForTests(null);
  await fs.rm(root, { recursive: true, force: true, maxRetries: 5, retryDelay: 50 });
});

describe("a flow's render in the render queue (T22)", () => {
  it('is a heavy job labelled with the flow; the flow waits while it waits, then files the video', async () => {
    const r = runner();
    const { runId } = await r.start(base);
    const job = await waitForJob();
    expect(job).toMatchObject({ source: 'flow', callerName: 'Explainer test', sourceRef: runId, kind: 'render', attached: true, status: 'queued' });
    expect(job.outputPath).toBe(path.join(libraryRoot, 'flows', 'explainer-test', 'explainer.mp4'));
    // Waiting its turn (another render holds the only place): the run is not done.
    await new Promise((res) => setTimeout(res, 50));
    expect((await run(runId)).nodes['n-render'].status).toBe('running');
    await startJob(job.id);
    await r.wait(runId);
    const state = await run(runId);
    expect(state.status, state.error ?? '').toBe('success');
    expect(state.nodes['n-save'].status).toBe('done');
  });

  it('a render that fails reports the render error in the flow result', async () => {
    engineBehaviour = 'fail';
    const r = runner();
    const { runId } = await r.start(base);
    const job = await waitForJob();
    await startJob(job.id);
    await r.wait(runId);
    const state = await run(runId);
    expect(state.status).toBe('error');
    expect(state.nodes['n-render'].error).toContain('The render failed: Chromium crashed');
  });

  it('cancelling the job from the Queue screen fails the step with a plain message', async () => {
    const r = runner();
    const { runId } = await r.start(base);
    const job = await waitForJob();
    cancelFromQueue(job.id);
    await r.wait(runId);
    const state = await run(runId);
    expect(state.status).toBe('error');
    expect(state.nodes['n-render'].error).toBe('The render was cancelled from the render queue, so this step stopped.');
    const artifacts = await openRunArtifacts(path.join(root, 'flows', doc.id, 'runs', runId));
    const jobArtifact = artifacts.list().find((a) => a.kind === 'job');
    expect(jobArtifact?.kind === 'job' ? jobArtifact.payload.status : '').toBe('cancelled');
  });

  it("cancelling the flow run cancels its queue job", async () => {
    const r = runner();
    const { runId } = await r.start(base);
    const job = await waitForJob();
    expect(r.cancel(runId)).toBe(true);
    await r.wait(runId);
    expect((await run(runId)).status).toBe('cancelled');
    expect(rows.get(job.id)?.job.status).toBe('cancelled');
  });
});
