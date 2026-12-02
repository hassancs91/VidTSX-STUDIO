import { beforeEach, describe, expect, it, vi } from 'vitest';

/**
 * Bug F1: a flow / agent / assistant local image step said "sd-cli is not
 * installed" until the Images screen had initialised the engine, because only
 * the Images / AI Models IPC handlers ran `ensureSdImageEngine`. These tests
 * drive the provider that `registerLocalImageProvider` actually registers,
 * with a fake local engine, and never touch the Images IPC.
 */

const h = vi.hoisted(() => {
  const state = { cliPath: '', installed: true, scanFails: false };
  const model = {
    id: 'sdxl-lightning',
    name: 'SDXL Lightning',
    issues: [] as string[],
    meta: { family: 'sdxl', defaults: {}, capabilities: { txt2img: true, img2img: true } },
  };
  const imageLocalEngine = {
    tryResolve: () => null,
    initialize: vi.fn((_resolver: unknown, cliPath: string) => {
      state.cliPath = cliPath;
    }),
    // The real engine checks existsSync(path) — '' (never initialised) is false.
    isSdCliAvailable: vi.fn(() => state.cliPath !== '' && state.installed),
    getAvailableModels: vi.fn(() => [model]),
    getActiveModelId: vi.fn(() => ''),
    setActiveModel: vi.fn(),
    enqueueAwait: vi.fn(() => ({
      requestId: 'req-1',
      promise: Promise.resolve({ imageBase64: 'AAAA', width: 1280, height: 704 }),
    })),
    cancel: vi.fn(),
    onModelUsed: null as unknown,
    onSpawn: null as unknown,
  };
  const registered: unknown[] = [];
  const scanImageLibrary = vi.fn(async () => {
    if (state.scanFails) throw new Error('scan exploded');
  });
  return { state, imageLocalEngine, registered, scanImageLibrary };
});

vi.mock('electron', () => ({ app: { getPath: () => '/tmp' } }));
vi.mock('../../logging/log-engine', () => {
  const logger = { info: vi.fn(), warn: vi.fn(), debug: vi.fn(), error: vi.fn() };
  return { logEngine: { ...logger, createLogger: () => logger } };
});
vi.mock('../../local-image-engine', () => ({
  imageLocalEngine: h.imageLocalEngine,
  FAMILY_PARAM_SCHEMAS: { sdxl: {} },
}));
vi.mock('../../image-engine', () => ({
  IMAGE_PROVIDER_PRESETS: [],
  imageEngine: {
    setParamResolver: vi.fn(),
    getProviders: () => [],
    registerInstance: (p: unknown) => h.registered.push(p),
  },
}));
vi.mock('../../image-engine/providers/gemini-cli-provider', () => ({ GeminiCliImageProvider: class {} }));
vi.mock('../../image-engine/providers/codex-cli-provider', () => ({ CodexCliImageProvider: class {} }));
vi.mock('./agy-cli', () => ({ agyCliService: {} }));
vi.mock('./codex-cli', () => ({ codexCliService: {} }));
vi.mock('./content-safety/install', () => ({ installContentSafetyGuard: vi.fn() }));
vi.mock('./settings', () => ({
  loadSettings: vi.fn(),
  getProviderCredentials: vi.fn(async () => ({})),
  getCloudflareAccountId: vi.fn(),
  getSdImageSettings: vi.fn(async () => ({ activeModelId: 'sdxl-lightning' })),
}));
vi.mock('./provider-models', () => ({ getProviderImageModels: vi.fn(async () => []) }));
vi.mock('./sdimage-preflight', () => ({
  applySdGenerationPreflight: vi.fn(async (request: unknown) => ({ request })),
}));
vi.mock('./image-model-params', () => ({ resolveImageModelParams: vi.fn() }));
vi.mock('./sdimage-models', () => ({
  getSdCliBinaryPath: () => 'C:/fake/sd-cli/sd-cli.exe',
  isSdCliInstalled: () => h.state.installed,
}));
vi.mock('./sdimage-library', () => ({
  createSdModelResolver: () => ({}),
  getImageModelsDir: async () => '/tmp/models',
  registerImageCategory: vi.fn(),
  scanImageLibrary: h.scanImageLibrary,
}));
vi.mock('./model-usage', () => ({ usageStore: { recordUse: vi.fn() } }));

import { registerLocalImageProvider } from './image-init';
import { resetSdImageEngine } from './sdimage-init';
import type { LocalSdImageProvider } from '../../image-engine/providers/local-sd-provider';

function freshProvider(): LocalSdImageProvider {
  h.registered.length = 0;
  registerLocalImageProvider();
  expect(h.registered).toHaveLength(1);
  return h.registered[0] as LocalSdImageProvider;
}

const txt2img = { operation: 'text-to-image' as const, prompt: 'a thumbnail', width: 1280, height: 704 };

describe('local image provider initialises the engine on demand (F1)', () => {
  beforeEach(() => {
    resetSdImageEngine(); // a fresh app run: nothing has called the Images IPC
    vi.clearAllMocks();
    h.state.cliPath = '';
    h.state.installed = true;
    h.state.scanFails = false;
  });

  it('a cold generate (no Images screen) runs the init once and then uses sd-cli', async () => {
    const provider = freshProvider();
    const result = await provider.generate(txt2img);

    expect(h.scanImageLibrary).toHaveBeenCalledTimes(1);
    expect(h.imageLocalEngine.initialize).toHaveBeenCalledTimes(1);
    expect(h.imageLocalEngine.initialize).toHaveBeenCalledWith(expect.anything(), 'C:/fake/sd-cli/sd-cli.exe');
    expect(h.imageLocalEngine.setActiveModel).toHaveBeenCalledWith('sdxl-lightning');
    expect(h.imageLocalEngine.enqueueAwait).toHaveBeenCalledTimes(1);
    expect(result).toMatchObject({ provider: 'local', model: 'sdxl-lightning', images: [{ width: 1280 }] });
  });

  it('concurrent and repeated calls share one init', async () => {
    const provider = freshProvider();
    await Promise.all([provider.readiness(), provider.generate(txt2img), provider.generate(txt2img)]);
    await provider.generate(txt2img);
    provider.getSupportedModels();

    expect(h.scanImageLibrary).toHaveBeenCalledTimes(1);
    expect(h.imageLocalEngine.initialize).toHaveBeenCalledTimes(1);
    expect(h.imageLocalEngine.enqueueAwait).toHaveBeenCalledTimes(3);
  });

  it('readiness() on a cold start reports ready instead of "sd-cli is not installed"', async () => {
    const provider = freshProvider();
    await expect(provider.readiness()).resolves.toEqual({ ready: true });
  });

  it('a truly missing sd-cli still says so after the init', async () => {
    h.state.installed = false;
    const provider = freshProvider();
    await expect(provider.readiness()).resolves.toMatchObject({ ready: false, reason: expect.stringMatching(/sd-cli is not installed/) });
    await expect(provider.generate(txt2img)).rejects.toThrow(/sd-cli is not installed/);
    expect(h.scanImageLibrary).toHaveBeenCalledTimes(1);
  });

  it('a failed init surfaces its own error and is retried on the next call', async () => {
    h.state.scanFails = true;
    const provider = freshProvider();
    await expect(provider.generate(txt2img)).rejects.toThrow(/local image engine could not start: scan exploded/);

    h.state.scanFails = false;
    await expect(provider.generate(txt2img)).resolves.toMatchObject({ model: 'sdxl-lightning' });
    expect(h.scanImageLibrary).toHaveBeenCalledTimes(2);
    expect(h.imageLocalEngine.initialize).toHaveBeenCalledTimes(1);
  });
});
