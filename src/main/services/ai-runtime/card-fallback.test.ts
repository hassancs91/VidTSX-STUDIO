import { describe, expect, it, vi, beforeEach, afterAll } from 'vitest';
import fs from 'fs/promises';
import { existsSync } from 'fs';
import os from 'os';
import path from 'path';
import type { AiRuntimeCatalogueEntry } from './catalogue';
import type { GpuFacts } from './preflight';

/**
 * The self-test of a GPU build runs one operation on the card. When the runner answers
 * "this build does not support this card" (`gpu-unsupported-card`), the install drops that
 * build, installs the CPU build and leaves a marker in the runtime root, which the status
 * reads on every call (so also after a restart). Any other failure fails the install as before.
 * Mocks as in install-build.test.ts: no Electron, no network, no Python.
 */
const tmpRoot = await fs.mkdtemp(path.join(os.tmpdir(), 'ai-runtime-fallback-test-'));

type Build = 'cpu' | 'cu126' | 'cu130';

const state = vi.hoisted(() => ({
  cu130: null as AiRuntimeCatalogueEntry | null,
  gpu: null as GpuFacts | null,
  /** When set, the triposr self-test of a GPU build ends with this protocol error. */
  gpuError: null as { code: string; message: string } | null,
}));

vi.mock('./catalogue', async (importOriginal) => {
  const actual = await importOriginal<typeof import('./catalogue')>();
  return {
    ...actual,
    get AI_RUNTIME_CU130_ENTRY() {
      return state.cu130;
    },
  };
});
vi.mock('./preflight', async (importOriginal) => {
  const actual = await importOriginal<typeof import('./preflight')>();
  // The real entries need gigabytes of free space; the disk rule is not what this file tests.
  return { ...actual, checkDisk: () => null };
});
vi.mock('../../utils/paths', () => ({
  getAiRuntimeRoot: () => tmpRoot,
  getAiRuntimeDir: (version: string, variant: string) => path.join(tmpRoot, `${version}-${variant}`),
  getPipelinesDir: () => path.join(tmpRoot, 'pipelines'),
}));
vi.mock('../../../logging/log-engine', () => ({
  logEngine: { createLogger: () => ({ info() {}, warn() {}, error() {}, debug() {} }) },
}));
vi.mock('./gpu', () => ({ getGpuFacts: async () => state.gpu }));

const enqueueDownload = vi.fn();
vi.mock('../download-manager', () => ({
  enqueueDownload: (...args: unknown[]) => enqueueDownload(...args),
  cancelDownload: () => {},
  getAllDownloads: () => [],
}));

const selftestCalls: string[] = [];
vi.mock('./selftest', () => ({
  runPipelineSelftest: async (python: string, _dir: string, pipeline: string, opts?: { mode?: string }) => {
    const build = buildOfPython(python);
    selftestCalls.push(`${build}:${pipeline}:${opts?.mode ?? 'selftest'}`);
    if (build !== 'cpu' && pipeline === 'triposr' && !opts?.mode && state.gpuError) {
      // What selftest.ts rejects with for an error line: the message behind the pipeline's name, the line's code.
      throw Object.assign(new Error(`triposr: ${state.gpuError.message}`), { code: state.gpuError.code });
    }
    const onGpu = build !== 'cpu';
    return {
      ready: { type: 'ready', torch: pipeline === 'rembg' ? null : torchOf(build), cuda: onGpu, device: onGpu ? 'FIXTURE CARD' : 'cpu', vramMb: 0, gpuOp: onGpu },
      ms: 1,
      stderrTail: '',
    };
  },
}));

const { installAiRuntime } = await import('./install');
const { getAiRuntimeStatus, scanInstalledRuntime } = await import('./status');
const { AI_RUNTIME_CATALOGUE, AI_RUNTIME_VERSION } = await import('./catalogue');
const { resolveRuntimeBuild, runtimeBuildCatalogue, runtimeFallback } = await import('./runtime-build');
const {
  AI_RUNTIME_FALLBACK_MARKER,
  applyFallbackMarker,
  fallbackMarkerApplies,
  parseRuntimeFallbackMarker,
  readRuntimeFallbackMarker,
  writeRuntimeFallbackMarker,
} = await import('./fallback-marker');

interface EnqueueOpts {
  extraction: { destDir: string };
  metadata: { build: Build };
}

/** FIXTURE, not a real runtime: the URL, hash, sizes and torch string are made up for this test. */
const FIXTURE_CU130: AiRuntimeCatalogueEntry = {
  version: AI_RUNTIME_VERSION,
  variant: 'cu130',
  urls: ['https://fixture.invalid/ai-runtime/FIXTURE-cu130.zip'],
  sha256: 'f'.repeat(64),
  bytes: 1000,
  bytesOnDisk: 2000,
  files: 2,
  extractedDir: 'python',
  python: '3.11.15',
  torch: '0.0.0+fixture-cu130',
  cuda: '13.0',
  minDriver: null,
  maxRelativePathLength: 126,
  lockSha256: '0'.repeat(64),
  licence: 'FIXTURE',
};

/** FIXTURE cards: only the names matter (the driver number is made up, far above any floor). */
const RTX_4090: GpuFacts = { name: 'NVIDIA GeForce RTX 4090', driverVersion: '999.99', vramTotalMB: 24000 };
const RTX_3060: GpuFacts = { name: 'NVIDIA GeForce RTX 3060', driverVersion: '999.99', vramTotalMB: 12000 };
const RTX_5080: GpuFacts = { name: 'NVIDIA GeForce RTX 5080', driverVersion: '999.99', vramTotalMB: 16000 };

/** FIXTURE error lines: the codes are the runner's; the text after the first sentence is made up. */
const UNSUPPORTED = { code: 'gpu-unsupported-card', message: 'This AI runtime build does not support this graphics card. FIXTURE exception text' };
const GPU_FAILED = { code: 'gpu-selftest-failed', message: 'The AI runtime could not run a test operation on the graphics card. FIXTURE exception text' };

const dirOf = (build: Build): string => path.join(tmpRoot, `${AI_RUNTIME_VERSION}-${build}`);
const torchOf = (build: Build): string => (build === 'cu130' ? FIXTURE_CU130.torch : AI_RUNTIME_CATALOGUE[build].torch);

/** The fake python.exe sits in `<root>/<version>-<build>[.tmp]/python/`: its path names the build under test. */
function buildOfPython(python: string): Build {
  const folder = path.basename(path.dirname(path.dirname(python))).replace(/\.tmp$/, '');
  return folder.endsWith('-cpu') ? 'cpu' : folder.endsWith('-cu130') ? 'cu130' : 'cu126';
}

/** Pretend the engine downloaded + extracted the zip: write a manifest and a fake python.exe. */
async function writeRuntimeFolder(dir: string, build: Build): Promise<void> {
  await fs.mkdir(path.join(dir, 'python'), { recursive: true });
  await fs.writeFile(path.join(dir, 'python', 'python.exe'), 'fake');
  await fs.writeFile(
    path.join(dir, 'manifest.json'),
    JSON.stringify({
      schema: 1, name: `${AI_RUNTIME_VERSION}-${build}`, version: AI_RUNTIME_VERSION, variant: build,
      python: '3.11.15', torch: torchOf(build), cuda: null, minDriver: null, maxRelativePathLength: 126,
      bytesOnDisk: 10, files: 2, pythonDir: 'python',
    }),
  );
}

const downloadedBuilds = (): Build[] => enqueueDownload.mock.calls.map((call) => (call[0] as EnqueueOpts).metadata.build);

beforeEach(async () => {
  enqueueDownload.mockReset();
  enqueueDownload.mockImplementation((opts: EnqueueOpts) => writeRuntimeFolder(opts.extraction.destDir, opts.metadata.build));
  selftestCalls.length = 0;
  state.cu130 = null;
  state.gpu = RTX_4090;
  state.gpuError = null;
  await fs.rm(tmpRoot, { recursive: true, force: true });
  await fs.mkdir(tmpRoot, { recursive: true });
});

afterAll(async () => {
  await fs.rm(tmpRoot, { recursive: true, force: true });
});

describe('the marker file', () => {
  it('is a file in the runtime root that reads back what was written', async () => {
    await writeRuntimeFallbackMarker(tmpRoot, { build: 'cu126', gpuName: ' FIXTURE CARD ', version: AI_RUNTIME_VERSION, at: '2026-01-01T00:00:00.000Z', detail: 'FIXTURE' });
    expect((await fs.stat(path.join(tmpRoot, AI_RUNTIME_FALLBACK_MARKER))).isFile()).toBe(true);
    expect(await readRuntimeFallbackMarker(tmpRoot)).toEqual({ build: 'cu126', gpuName: 'FIXTURE CARD', version: AI_RUNTIME_VERSION, at: '2026-01-01T00:00:00.000Z', detail: 'FIXTURE' });
  });

  it('is not written for the CPU build or without a card name, and a missing or damaged file reads as none', async () => {
    await writeRuntimeFallbackMarker(tmpRoot, { build: 'cpu', gpuName: 'FIXTURE CARD', version: AI_RUNTIME_VERSION, at: '', detail: '' });
    await writeRuntimeFallbackMarker(tmpRoot, { build: 'cu126', gpuName: null, version: AI_RUNTIME_VERSION, at: '', detail: '' });
    expect(await fs.readdir(tmpRoot)).toEqual([]);
    expect(await readRuntimeFallbackMarker(tmpRoot)).toBeNull();
    expect(parseRuntimeFallbackMarker('not json')).toBeNull();
    expect(parseRuntimeFallbackMarker('{"build":"cpu","gpuName":"FIXTURE CARD"}')).toBeNull();
    expect(parseRuntimeFallbackMarker('{"build":"cu126","gpuName":""}')).toBeNull();
    expect(parseRuntimeFallbackMarker('{"build":"cu999","gpuName":"FIXTURE CARD"}')).toBeNull();
  });

  it('applies only to the same card and only while the app would still pick the build that failed', () => {
    const marker = parseRuntimeFallbackMarker('{"build":"cu126","gpuName":"FIXTURE CARD"}');
    expect(marker).not.toBeNull();
    expect(fallbackMarkerApplies(marker, 'FIXTURE CARD', 'cu126')).toBe(true);
    expect(fallbackMarkerApplies(marker, 'ANOTHER CARD', 'cu126')).toBe(false);
    expect(fallbackMarkerApplies(marker, null, 'cu126')).toBe(false);
    expect(fallbackMarkerApplies(marker, 'FIXTURE CARD', 'cu130')).toBe(false);
    expect(fallbackMarkerApplies(marker, 'FIXTURE CARD', 'cpu')).toBe(false);
    expect(fallbackMarkerApplies(null, 'FIXTURE CARD', 'cu126')).toBe(false);
  });

  it('turns the recommendation into the CPU runtime with the message, or leaves it alone', () => {
    const catalogue = runtimeBuildCatalogue(AI_RUNTIME_CATALOGUE);
    const resolved = resolveRuntimeBuild(RTX_4090, catalogue);
    expect(resolved.build).toBe('cu126');
    const marker = parseRuntimeFallbackMarker(JSON.stringify({ build: 'cu126', gpuName: RTX_4090.name }));
    const fallback = runtimeFallback('build-unsupported-card', 'cu126', RTX_4090.name);
    expect(applyFallbackMarker(resolved, marker, RTX_4090.name, catalogue.cpu)).toEqual({
      build: 'cpu', entry: catalogue.cpu, variant: 'cpu', reason: fallback.message, fallback,
    });
    expect(applyFallbackMarker(resolved, marker, RTX_3060.name, catalogue.cpu)).toBe(resolved);
    expect(applyFallbackMarker(resolved, null, RTX_4090.name, catalogue.cpu)).toBe(resolved);
  });
});

describe('a GPU build that does not support the card', () => {
  it('is dropped: the CPU build installs, the marker is written, the status carries the fallback', async () => {
    state.gpuError = UNSUPPORTED;
    await installAiRuntime();

    expect(downloadedBuilds()).toEqual(['cu126', 'cpu']);
    expect(existsSync(dirOf('cu126'))).toBe(false);
    expect(existsSync(`${dirOf('cu126')}.tmp`)).toBe(false);
    expect(existsSync(dirOf('cpu'))).toBe(true);
    // Written before the CPU install, so it also survived that install's clean-up of the root.
    expect(await readRuntimeFallbackMarker(tmpRoot)).toMatchObject({ build: 'cu126', gpuName: RTX_4090.name, version: AI_RUNTIME_VERSION });

    const status = await getAiRuntimeStatus();
    expect(status.state).toBe('installed');
    expect(status.installed?.variant).toBe('cpu');
    expect(status.recommendedVariant).toBe('cpu');
    expect(status.fallback).toEqual(runtimeFallback('build-unsupported-card', 'cu126', RTX_4090.name));
    expect(status.recommendationReason).toBe(status.fallback?.message);
    expect(status.lastError).toBeNull();
  });

  it('is remembered: a later install with no slot asked goes straight to the CPU build', async () => {
    state.gpuError = UNSUPPORTED;
    await installAiRuntime();
    enqueueDownload.mockClear();
    selftestCalls.length = 0;

    await installAiRuntime();
    expect(enqueueDownload).not.toHaveBeenCalled();
    expect(selftestCalls.every((call) => call.startsWith('cpu:'))).toBe(true);
    expect((await getAiRuntimeStatus()).fallback?.code).toBe('build-unsupported-card');
  });

  it('stops applying when another card is in the machine', async () => {
    state.gpuError = UNSUPPORTED;
    await installAiRuntime();

    state.gpu = RTX_3060;
    const status = await getAiRuntimeStatus();
    expect(status.fallback).toBeNull();
    expect(status.recommendedVariant).toBe('cu126');
  });

  it('can be tried again by asking for the GPU slot; a pass clears the marker', async () => {
    state.gpuError = UNSUPPORTED;
    await installAiRuntime();
    enqueueDownload.mockClear();

    state.gpuError = null;
    await installAiRuntime({ variant: 'cu126' });
    expect(downloadedBuilds()).toEqual(['cu126']);
    expect(existsSync(dirOf('cu126'))).toBe(true);
    expect(existsSync(dirOf('cpu'))).toBe(false);
    expect(await readRuntimeFallbackMarker(tmpRoot)).toBeNull();
    const status = await getAiRuntimeStatus();
    expect(status.fallback).toBeNull();
    expect(status.recommendedVariant).toBe('cu126');
    expect(status.installed?.variant).toBe('cu126');
  });

  it('falls back again, and keeps the marker, when the retry fails the same way', async () => {
    state.gpuError = UNSUPPORTED;
    await installAiRuntime();
    enqueueDownload.mockClear();

    await installAiRuntime({ variant: 'cu126' });
    expect(downloadedBuilds()).toEqual(['cu126']);
    expect(existsSync(`${dirOf('cu126')}.tmp`)).toBe(false);
    expect(existsSync(dirOf('cpu'))).toBe(true);
    expect(await readRuntimeFallbackMarker(tmpRoot)).toMatchObject({ build: 'cu126', gpuName: RTX_4090.name });
  });

  it('replaces a GPU build that is already in place (Install pressed again: the verify-only path)', async () => {
    await installAiRuntime();
    expect(existsSync(dirOf('cu126'))).toBe(true);
    enqueueDownload.mockClear();

    state.gpuError = UNSUPPORTED;
    await installAiRuntime();
    expect(downloadedBuilds()).toEqual(['cpu']);
    expect(existsSync(dirOf('cu126'))).toBe(false);
    expect(existsSync(dirOf('cpu'))).toBe(true);
    expect(await readRuntimeFallbackMarker(tmpRoot)).toMatchObject({ build: 'cu126', gpuName: RTX_4090.name });
    expect((await getAiRuntimeStatus()).installed?.variant).toBe('cpu');
  });

  it('works the same for the cu130 build on an RTX 50 card (FIXTURE entry)', async () => {
    state.cu130 = FIXTURE_CU130;
    state.gpu = RTX_5080;
    state.gpuError = UNSUPPORTED;
    await installAiRuntime();

    expect(downloadedBuilds()).toEqual(['cu130', 'cpu']);
    expect(await readRuntimeFallbackMarker(tmpRoot)).toMatchObject({ build: 'cu130', gpuName: RTX_5080.name });
    const status = await getAiRuntimeStatus();
    expect(status.recommendedVariant).toBe('cpu');
    expect(status.fallback).toEqual(runtimeFallback('build-unsupported-card', 'cu130', RTX_5080.name));
  });
});

describe('any other failure of the self-test', () => {
  it('fails the install with its error: no CPU install, no marker', async () => {
    state.gpuError = GPU_FAILED;
    await expect(installAiRuntime()).rejects.toThrow('FIXTURE exception text');

    expect(downloadedBuilds()).toEqual(['cu126']);
    expect(existsSync(`${dirOf('cu126')}.tmp`)).toBe(false);
    expect(await fs.readdir(tmpRoot)).toEqual([]);
    expect(await scanInstalledRuntime()).toEqual({ kind: 'none' });
    expect((await getAiRuntimeStatus()).lastError).toContain('FIXTURE exception text');
  });

  it('a timeout fails the install too', async () => {
    state.gpuError = { code: 'timeout', message: 'FIXTURE timed out' };
    await expect(installAiRuntime()).rejects.toThrow('FIXTURE timed out');
    expect(await readRuntimeFallbackMarker(tmpRoot)).toBeNull();
    expect(existsSync(dirOf('cpu'))).toBe(false);
  });

  it('a GPU build that passes installs as before and leaves no marker', async () => {
    await installAiRuntime();
    expect(downloadedBuilds()).toEqual(['cu126']);
    expect(selftestCalls).toEqual(['cu126:triposr:selftest', 'cu126:rembg:selftest', 'cu126:triposr:warmup']);
    expect(await readRuntimeFallbackMarker(tmpRoot)).toBeNull();
    expect((await getAiRuntimeStatus()).fallback).toBeNull();
  });
});
