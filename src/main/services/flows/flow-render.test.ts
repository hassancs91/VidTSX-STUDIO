// The runner over the five-node composition flow (flows plan §6): input_text
// → generate_text → generate_composition → render_composition →
// save_to_library, with the REAL registry and invokeTool, a fake LLM, a fake
// build job engine (P3 part 4: generate_composition builds through the job
// engine; test-build-engine.ts), and a fake Remotion render standing in for
// the queue. What
// this proves: the render job settles in main (`flow-render.ts`), the MP4 is
// filed through the agents' reconciler and lands on the `video` port, the
// library copy happens, cancel reaches the render, and Resume reruns a
// failed render with a fresh job.

import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import fs from 'fs/promises';
import os from 'os';
import path from 'path';
import type { FlowDoc, FlowRunDoc, FlowRunEvent } from '../../../shared/types/flows';
import { rejectReply } from '../../../shared/flows/pause-reply';

let root = '';
let libraryRoot = '';
let renderBehaviour: 'ok' | 'fail' | 'hang' = 'ok';
const renders: Array<{ entryPath: string; outputPath: string; jobId?: string; compositionId?: string }> = [];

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
  };
});
vi.mock('../media/remotion-render', () => ({
  renderTsxToMp4: async (opts: { entryPath: string; outputPath: string; jobId?: string; compositionId?: string; signal?: AbortSignal; onProgress?: (p: string, n: number) => void }) => {
    renders.push({ entryPath: opts.entryPath, outputPath: opts.outputPath, jobId: opts.jobId, compositionId: opts.compositionId });
    if (renderBehaviour === 'fail') throw new Error('Chromium crashed');
    if (renderBehaviour === 'hang') {
      await new Promise<void>((resolve) => opts.signal?.addEventListener('abort', () => resolve(), { once: true }));
      throw new Error('renderMedia() got cancelled');
    }
    opts.onProgress?.('rendering', 50);
    await fs.mkdir(path.dirname(opts.outputPath), { recursive: true });
    await fs.writeFile(opts.outputPath, 'mp4');
    return { outputPath: opts.outputPath, fileSize: 3, width: 1920, height: 1080, fps: 30, durationInFrames: 180 };
  },
}));

const { getNode } = await import('../agents/tools/registry');
const { invokeTool } = await import('../agents/tools/invoke-tool');
const { openRunArtifacts, readRunDoc, writeRunDoc } = await import('./flow-run-store');
const { settleJob } = await import('./flow-jobs');
const { FlowRunner } = await import('./flow-runner');
const { setBuildEngineForTests } = await import('../agents/tools/composition-build');
const { fakeBuildEngine } = await import('../agents/tools/test-build-engine');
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
  root = await fs.mkdtemp(path.join(os.tmpdir(), 'flow-render-'));
  libraryRoot = path.join(root, 'assets');
  await fs.mkdir(libraryRoot, { recursive: true });
  renders.length = 0;
  renderBehaviour = 'ok';
  engine = fakeBuildEngine();
  setBuildEngineForTests(engine);
});

afterEach(async () => {
  setBuildEngineForTests(null);
  await fs.rm(root, { recursive: true, force: true, maxRetries: 5, retryDelay: 50 });
});

describe('the five-node composition flow through a main-side render', () => {
  it('renders the composition in main, files the MP4 on the video port, and saves it to the library folder', async () => {
    const r = runner();
    const { runId } = await r.start(base);
    await r.wait(runId);
    const state = await run(runId);
    expect(state.status, state.error ?? '').toBe('success');
    expect(Object.values(state.nodes).map((n) => n.status)).toEqual(['done', 'done', 'done', 'done', 'done']);

    // The render was asked for the composition's TSX in the run's workspace, with the tool's job id.
    expect(renders).toHaveLength(1);
    expect(renders[0].entryPath).toBe(path.join(root, 'flows', doc.id, 'runs', runId, 'files', 'compositions', 'explainer', 'v1.tsx'));
    // The node's build: origin flow, into the run's reserved folder, its seconds as frames.
    expect(engine.builds[0].owner).toMatchObject({ origin: 'flow', into: path.join(root, 'flows', doc.id, 'runs', runId, 'files', 'compositions', 'explainer') });
    expect(engine.builds[0].request.build?.format).toEqual({ width: 1920, height: 1080, fps: 30, durationInFrames: 180 });
    expect(renders[0].outputPath).toBe(path.join(libraryRoot, 'flows', 'explainer-test', 'explainer.mp4'));
    expect(renders[0].compositionId).toBe('main');

    // The job artifact settled through the agents' reconciler; the video is on the port.
    const artifacts = await openRunArtifacts(path.join(root, 'flows', doc.id, 'runs', runId));
    const job = artifacts.list().find((a) => a.kind === 'job');
    expect(job?.kind === 'job' ? job.payload : null).toMatchObject({ job: 'render', status: 'completed', outputRelPath: 'flows/explainer-test/explainer.mp4', resultArtifactId: 'video-3' });
    expect(renders[0].jobId).toBe(job?.kind === 'job' ? job.payload.jobId : '');
    expect(state.nodes['n-render'].outputs).toEqual({ video: { kind: 'artifact', artifactId: 'video-3', artifactKind: 'video' } });
    const video = artifacts.get('video-3');
    expect(video?.kind === 'video' ? video.payload : null).toMatchObject({ relPath: 'flows/explainer-test/explainer.mp4', durationSeconds: 6, width: 1920 });
    expect(state.nodes['n-render'].notes).toEqual(expect.arrayContaining([expect.stringContaining('Rendering… 50%')]));

    // save_to_library copied it into the folder and put the copy on its video port only.
    expect(await fs.readFile(path.join(libraryRoot, 'generated', 'explainers', 'explainer.mp4'), 'utf-8')).toBe('mp4');
    expect(Object.keys(state.nodes['n-save'].outputs ?? {})).toEqual(['video']);
    expect(state.nodes['n-script'].outputs).toEqual({ text: { kind: 'text', value: 'SCRIPT for Script:\n\nflows' } });
  });

  it('a failed render marks the node error with the reason; Resume reruns it with a fresh job and succeeds', async () => {
    renderBehaviour = 'fail';
    const r = runner();
    const { runId } = await r.start(base);
    await r.wait(runId);
    let state = await run(runId);
    expect(state.status).toBe('error');
    expect(state.nodes['n-render']).toMatchObject({ status: 'error', error: expect.stringContaining('Chromium crashed') });
    expect(state.nodes['n-save'].status).toBe('skipped');

    renderBehaviour = 'ok';
    await r.resume({ ...base, runId });
    await r.wait(runId);
    state = await run(runId);
    expect(state.status).toBe('success');
    expect(state.nodes['n-render'].attempts).toBe(2);
    expect(renders).toHaveLength(2);
    expect(renders[1].jobId).not.toBe(renders[0].jobId);
    // The failed render left no file, so the same output name is free again.
    expect(renders[1].outputPath).toBe(path.join(libraryRoot, 'flows', 'explainer-test', 'explainer.mp4'));
    const artifacts = await openRunArtifacts(path.join(root, 'flows', doc.id, 'runs', runId));
    const jobs = artifacts.list().filter((a) => a.kind === 'job');
    expect(jobs.map((j) => (j.kind === 'job' ? j.payload.status : ''))).toEqual(['failed', 'completed']);
  });

  it('cancel reaches the render through the signal; the job is cancelled and the node skipped', async () => {
    renderBehaviour = 'hang';
    const r = runner();
    const { runId } = await r.start(base);
    while (renders.length === 0) await new Promise((res) => setTimeout(res, 10));
    expect(r.cancel(runId)).toBe(true);
    await r.wait(runId);
    const state = await run(runId);
    expect(state.status).toBe('cancelled');
    expect(state.nodes['n-render'].status).toBe('skipped');
    const artifacts = await openRunArtifacts(path.join(root, 'flows', doc.id, 'runs', runId));
    const job = artifacts.list().find((a) => a.kind === 'job');
    expect(job?.kind === 'job' ? job.payload.status : '').toBe('cancelled');
  });
});

describe('the TSX node in a flow (P3 part 7)', () => {
  const withCompose = (config: Record<string, unknown>, pause = false): FlowDoc => ({
    ...doc,
    graph: { ...doc.graph, nodes: doc.graph.nodes.map((n) => (n.id === 'n-compose' ? { ...n, pause, config: { ...n.config, ...config } } : n)) },
  });

  it("the inspector's strings and a run-form Budget param pass zod and reach the build", async () => {
    const budgeted: FlowDoc = {
      ...withCompose({ budget: 'standard', loop: 'on', generatedImages: 'off' }),
      params: [...doc.params, { id: 'budget', label: 'Budget', kind: 'select', options: ['quick', 'standard', 'craft'], bind: [{ nodeId: 'n-compose', key: 'budget' }] }],
    };
    const r = runner();
    const { runId } = await r.start({ ...base, doc: budgeted, params: { topic: 'flows', budget: 'quick' } });
    await r.wait(runId);
    const state = await run(runId);
    expect(state.status, state.error ?? '').toBe('success');
    expect(engine.builds[0].request.build).toMatchObject({
      budget: 'quick',
      format: { width: 1920, height: 1080, fps: 30, durationInFrames: 180, loop: true },
      maxGeneratedImages: 0,
    });
  });

  it('Retry with note edits the rejected composition; Stop run at the second card never renders', async () => {
    const events: FlowRunEvent[] = [];
    const pauseAt = async (n: number) => {
      // 15 s, not waitFor's 1 s default: on a busy machine the second build takes longer.
      await vi.waitFor(() => expect(events.filter((e) => e.kind === 'pause-request').length).toBeGreaterThan(n), {
        timeout: 15_000,
      });
      return events.filter((e) => e.kind === 'pause-request')[n] as Extract<FlowRunEvent, { kind: 'pause-request' }>;
    };
    const r = runner((e) => events.push(e));
    const { runId } = await r.start({ ...base, doc: withCompose({ budget: 'quick' }, true), mode: 'attended' });
    const first = await pauseAt(0);
    expect(first.request.payload).toMatchObject({ kind: 'approve', items: [{ artifactId: 'composition-1' }] });
    await r.reply(runId, rejectReply(first.request.id, 'Make the title twice as big.'));
    const second = await pauseAt(1);

    const folder = path.join(root, 'flows', doc.id, 'runs', runId, 'files', 'compositions', 'explainer');
    expect(engine.builds).toHaveLength(2);
    expect(engine.builds[1].request).toMatchObject({
      prompt: 'Make the title twice as big.',
      build: { budget: 'quick', editOf: { folderPath: folder, version: 1 }, maxGeneratedImages: 0 },
    });
    expect(engine.builds[1].owner?.into).toBeUndefined();
    const artifacts = await openRunArtifacts(path.join(root, 'flows', doc.id, 'runs', runId));
    const revised = artifacts.list().filter((a) => a.kind === 'composition').at(-1);
    expect(revised).toMatchObject({ version: 2, payload: { relPath: 'compositions/explainer/v2.tsx' } });
    expect(second.request.payload).toMatchObject({ kind: 'approve', items: [{ artifactId: revised?.id }] });

    await r.reply(runId, { requestId: second.request.id, status: 'cancelled' });
    await r.wait(runId);
    const state = await run(runId);
    expect(state.status).toBe('cancelled');
    expect(state.nodes['n-compose']).toMatchObject({ status: 'skipped', attempts: 2, rejections: 1 });
    expect(renders).toHaveLength(0);
  });
});
