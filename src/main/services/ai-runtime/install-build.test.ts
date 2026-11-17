import { describe, expect, it, vi, beforeEach, afterAll } from 'vitest';
import fs from 'fs/promises';
import { existsSync } from 'fs';
import os from 'os';
import path from 'path';
import type { AiRuntimeCatalogueEntry } from './catalogue';
import type { GpuFacts } from './preflight';

/**
 * The install plumbing for the CUDA 13.0 build (`cu130`) that RTX 50 cards need, with the
 * mocks of install.test.ts (no Electron, no network, no Python) plus a card name.
 * Both catalogue states are covered:
 *   - no cu130 entry (2.0 as shipped): the CPU build installs and the status says why;
 *   - a cu130 entry present: THAT entry is downloaded, verified and revealed as
 *     `<version>-cu130`, which the status and the scan show as the GPU slot.
 * The cu130 entry below is a FIXTURE: catalogue.ts keeps `AI_RUNTIME_CU130_ENTRY = null`.
 */
const tmpRoot = await fs.mkdtemp(path.join(os.tmpdir(), 'ai-runtime-build-test-'));

const state = vi.hoisted(() => ({
  cu130: null as AiRuntimeCatalogueEntry | null,
  gpu: null as GpuFacts | null,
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

let selftestTorch = '2.14.0+cpu';
const selftestCalls: string[] = [];
vi.mock('./selftest', () => ({
  runPipelineSelftest: async (_py: string, _dir: string, pipeline: string, opts?: { mode?: string }) => {
    selftestCalls.push(`${pipeline}:${opts?.mode ?? 'selftest'}`);
    return { ready: { type: 'ready', torch: pipeline === 'rembg' ? null : selftestTorch, cuda: false, device: 'cpu', vramMb: 0 }, ms: 1, stderrTail: '' };
  },
}));

const { installAiRuntime, getAiRuntimeInstallProgress } = await import('./install');
const { scanInstalledRuntime, isAiRuntimeAvailable, getAiRuntimeStatus } = await import('./status');
const { AI_RUNTIME_CATALOGUE, AI_RUNTIME_VERSION, aiRuntimeDirName, parseAiRuntimeDirName } = await import('./catalogue');
const { parseAiRuntimeManifest } = await import('./manifest');

interface EnqueueOpts {
  id: string;
  url: string;
  sha256: string;
  destPath: string;
  extraction: { destDir: string };
  metadata: Record<string, string>;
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
const RTX_5080: GpuFacts = { name: 'NVIDIA GeForce RTX 5080', driverVersion: '999.99', vramTotalMB: 16000 };
const RTX_4090: GpuFacts = { name: 'NVIDIA GeForce RTX 4090', driverVersion: '999.99', vramTotalMB: 24000 };

const dirOf = (build: string): string => path.join(tmpRoot, `${AI_RUNTIME_VERSION}-${build}`);

let manifestVariant = 'cpu';
/** Pretend the engine downloaded + extracted the zip: write a manifest and a fake python.exe. */
async function writeRuntimeFolder(dir: string): Promise<void> {
  await fs.mkdir(path.join(dir, 'python'), { recursive: true });
  await fs.writeFile(path.join(dir, 'python', 'python.exe'), 'fake');
  await fs.writeFile(
    path.join(dir, 'manifest.json'),
    JSON.stringify({
      schema: 1, name: `${AI_RUNTIME_VERSION}-${manifestVariant}`, version: AI_RUNTIME_VERSION, variant: manifestVariant,
      python: '3.11.15', torch: selftestTorch, cuda: null, minDriver: null, maxRelativePathLength: 126,
      bytesOnDisk: 10, files: 2, pythonDir: 'python',
    }),
  );
}

function useBuild(build: 'cpu' | 'cu126' | 'cu130'): void {
  manifestVariant = build;
  selftestTorch = build === 'cu130' ? FIXTURE_CU130.torch : AI_RUNTIME_CATALOGUE[build].torch;
}

const lastDownload = (): EnqueueOpts => enqueueDownload.mock.calls[enqueueDownload.mock.calls.length - 1][0] as EnqueueOpts;

beforeEach(async () => {
  enqueueDownload.mockReset();
  enqueueDownload.mockImplementation((opts: EnqueueOpts) => writeRuntimeFolder(opts.extraction.destDir));
  selftestCalls.length = 0;
  state.cu130 = null;
  state.gpu = RTX_5080;
  useBuild('cpu');
  await fs.rm(tmpRoot, { recursive: true, force: true });
  await fs.mkdir(tmpRoot, { recursive: true });
});

afterAll(async () => {
  await fs.rm(tmpRoot, { recursive: true, force: true });
});

describe('RTX 50 card, no cu130 entry in the catalogue (2.0 as shipped)', () => {
  it('a GPU install gets the CPU build, and the status says why', async () => {
    await installAiRuntime({ variant: 'cu126' });

    expect(enqueueDownload).toHaveBeenCalledTimes(1);
    const opts = lastDownload();
    expect(opts.id).toBe('ai-runtime-cpu');
    expect(opts.url).toBe(AI_RUNTIME_CATALOGUE.cpu.urls[0]);
    expect(opts.destPath).toBe(`${dirOf('cpu')}.zip`);
    expect(existsSync(path.join(dirOf('cpu'), 'manifest.json'))).toBe(true);
    expect(existsSync(dirOf('cu126'))).toBe(false);

    const status = await getAiRuntimeStatus();
    expect(status.recommendedVariant).toBe('cpu');
    expect(status.fallback).toMatchObject({ wanted: 'cu130', code: 'build-not-available' });
    expect(status.recommendationReason).toBe(status.fallback?.message);
    expect(status.variants.cu126.issue?.code).toBe('gpu-unsupported');
    expect(status.installed?.variant).toBe('cpu');
  });
});

describe('RTX 50 card, a cu130 entry present (FIXTURE)', () => {
  beforeEach(() => {
    state.cu130 = FIXTURE_CU130;
    useBuild('cu130');
  });

  it('downloads that entry, verifies it and reveals <version>-cu130 as the GPU slot', async () => {
    let duringDownload: ReturnType<typeof getAiRuntimeInstallProgress> = null;
    enqueueDownload.mockImplementation(async (opts: EnqueueOpts) => {
      duringDownload = getAiRuntimeInstallProgress();
      await writeRuntimeFolder(opts.extraction.destDir);
    });

    await installAiRuntime();

    expect(enqueueDownload).toHaveBeenCalledTimes(1);
    const opts = lastDownload();
    expect(opts.url).toBe(FIXTURE_CU130.urls[0]);
    expect(opts.sha256).toBe(FIXTURE_CU130.sha256);
    expect(opts.destPath).toBe(`${dirOf('cu130')}.zip`);
    expect(opts.extraction.destDir).toBe(`${dirOf('cu130')}.tmp`);
    // The task id and the phase stay on the SLOT: the renderer follows `install.downloadId`
    // and a model job cancels the runtime download by its slot.
    expect(opts.id).toBe('ai-runtime-cu126');
    expect(opts.metadata).toMatchObject({ type: 'ai-runtime', variant: 'cu126', build: 'cu130', version: AI_RUNTIME_VERSION });
    expect(duringDownload).toMatchObject({ variant: 'cu126', phase: 'downloading', downloadId: 'ai-runtime-cu126' });

    expect(existsSync(path.join(dirOf('cu130'), 'manifest.json'))).toBe(true);
    expect(existsSync(`${dirOf('cu130')}.tmp`)).toBe(false);
    expect(existsSync(dirOf('cu126'))).toBe(false);
    expect(selftestCalls).toEqual(['triposr:selftest', 'rembg:selftest', 'triposr:warmup']);

    const scan = await scanInstalledRuntime();
    expect(scan).toMatchObject({
      kind: 'installed',
      info: { version: AI_RUNTIME_VERSION, variant: 'cu126', dir: dirOf('cu130'), torch: FIXTURE_CU130.torch },
    });
    expect(await isAiRuntimeAvailable()).toBe(true);
  });

  it('a second install only re-verifies the cu130 folder (no download)', async () => {
    await installAiRuntime();
    enqueueDownload.mockClear();
    selftestCalls.length = 0;
    await installAiRuntime({ variant: 'cu126' });
    expect(enqueueDownload).not.toHaveBeenCalled();
    expect(selftestCalls).toEqual(['triposr:selftest', 'rembg:selftest', 'triposr:warmup']);
  });

  it('rejects a zip whose manifest is another build, and removes the staging folder', async () => {
    manifestVariant = 'cu126';
    await expect(installAiRuntime()).rejects.toThrow(/expected 2026\.\d{2}\.\d+-cu130/);
    expect(existsSync(`${dirOf('cu130')}.tmp`)).toBe(false);
    expect(existsSync(dirOf('cu130'))).toBe(false);
    expect((await scanInstalledRuntime()).kind).toBe('none');
  });

  it('rejects when the selftest reports another torch than the entry', async () => {
    selftestTorch = AI_RUNTIME_CATALOGUE.cu126.torch;
    await expect(installAiRuntime()).rejects.toThrow(/expected 0\.0\.0\+fixture-cu130/);
    expect(existsSync(dirOf('cu130'))).toBe(false);
  });

  it('replaces the CPU runtime that stood in before the entry existed', async () => {
    state.cu130 = null;
    useBuild('cpu');
    await installAiRuntime();
    expect(existsSync(dirOf('cpu'))).toBe(true);

    state.cu130 = FIXTURE_CU130;
    useBuild('cu130');
    await installAiRuntime();
    expect(existsSync(dirOf('cu130'))).toBe(true);
    expect(existsSync(dirOf('cpu'))).toBe(false);
  });

  it('the status describes the GPU slot from the cu130 entry', async () => {
    const status = await getAiRuntimeStatus();
    expect(status.recommendedVariant).toBe('cu126');
    expect(status.fallback ?? null).toBeNull();
    expect(status.variants.cu126).toMatchObject({
      variant: 'cu126',
      version: AI_RUNTIME_VERSION,
      torch: FIXTURE_CU130.torch,
      cuda: '13.0',
      bytes: FIXTURE_CU130.bytes,
      bytesOnDisk: FIXTURE_CU130.bytesOnDisk,
    });
    expect(status.variants.cu126.issue?.code).not.toBe('gpu-unsupported');
    expect(status.variants.cpu.torch).toBe(AI_RUNTIME_CATALOGUE.cpu.torch);
  });

  it('another card keeps the cu126 build', async () => {
    state.gpu = RTX_4090;
    useBuild('cu126');
    await installAiRuntime();
    const opts = lastDownload();
    expect(opts.url).toBe(AI_RUNTIME_CATALOGUE.cu126.urls[0]);
    expect(opts.metadata).toMatchObject({ variant: 'cu126', build: 'cu126' });
    expect(existsSync(path.join(dirOf('cu126'), 'manifest.json'))).toBe(true);
    expect(existsSync(dirOf('cu130'))).toBe(false);
    expect((await getAiRuntimeStatus()).variants.cu126.torch).toBe(AI_RUNTIME_CATALOGUE.cu126.torch);
  });
});

describe('the cu130 build on disk and in names', () => {
  it('an installed <version>-cu130 folder scans as the GPU slot', async () => {
    useBuild('cu130');
    await writeRuntimeFolder(dirOf('cu130'));
    const scan = await scanInstalledRuntime();
    expect(scan).toMatchObject({ kind: 'installed', info: { variant: 'cu126', version: AI_RUNTIME_VERSION, dir: dirOf('cu130') } });
    expect(await isAiRuntimeAvailable()).toBe(true);
  });

  it('folder names and manifests accept cu130, and still refuse unknown builds', () => {
    expect(aiRuntimeDirName('2026.09.1', 'cu130')).toBe('2026.09.1-cu130');
    expect(parseAiRuntimeDirName('2026.09.1-cu130')).toEqual({ version: '2026.09.1', variant: 'cu130' });
    expect(parseAiRuntimeDirName('2026.09.1-cu130.tmp')).toBeNull();
    expect(parseAiRuntimeDirName('2026.09.1-cu131')).toBeNull();
    const manifest = {
      schema: 1, name: '2026.09.1-cu130', version: '2026.09.1', variant: 'cu130', python: '3.11.15',
      torch: FIXTURE_CU130.torch, cuda: '13.0', minDriver: null, maxRelativePathLength: 126,
      bytesOnDisk: 10, files: 2, pythonDir: 'python',
    };
    expect(parseAiRuntimeManifest(manifest).variant).toBe('cu130');
    expect(() => parseAiRuntimeManifest({ ...manifest, variant: 'cu131' })).toThrow(/unknown variant/);
  });
});
