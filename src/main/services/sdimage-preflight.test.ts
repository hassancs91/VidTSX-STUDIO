import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { ResolvedSdModel, SdGenerationRequest } from '../../local-image-engine/types';

// Bug I1: the generation preflight must switch on the offload flags the VRAM plan needs.

const FLUX: ResolvedSdModel = {
  modelId: 'flux-schnell-q4',
  modelFilePath: 'D:\\models\\flux1-schnell-q4_0.gguf',
  family: 'flux1',
  defaults: { width: 1024, height: 1024, steps: 4, cfgScale: 1, sampler: 'euler' },
  capabilities: { txt2img: true, img2img: false, reference: false },
  useDiffusionModelFlag: true,
  companionPaths: {
    clipL: 'D:\\models\\clip_l.safetensors',
    t5xxl: 'D:\\models\\t5xxl_fp8_e4m3fn.safetensors',
    vae: 'D:\\models\\ae.safetensors',
  },
};
const SIZES: Record<string, number> = {
  [FLUX.modelFilePath]: 6_884_606_880,
  'D:\\models\\clip_l.safetensors': 246_144_152,
  'D:\\models\\t5xxl_fp8_e4m3fn.safetensors': 4_893_934_904,
  'D:\\models\\ae.safetensors': 335_304_388,
};

const state = vi.hoisted(() => ({ vramGB: 15 as number | null }));

vi.mock('fs/promises', () => ({
  stat: vi.fn(async (p: string) => {
    const size = SIZES[p];
    if (size === undefined) throw new Error(`ENOENT ${p}`);
    return { size };
  }),
}));
vi.mock('../../local-image-engine', () => ({
  imageLocalEngine: {
    getActiveModelId: () => 'flux-schnell-q4',
    tryResolve: (id: string) => (id === 'flux-schnell-q4' ? FLUX : null),
  },
}));
vi.mock('./sdimage-library', () => ({
  getLastScan: () => ({
    installed: [
      { id: 'flux-schnell-q4', origin: 'profile', sizeBytes: 6_884_606_880, meta: { family: 'flux1' } },
    ],
  }),
  scanImageLibrary: async () => ({ installed: [] }),
}));
vi.mock('./system-info', () => ({
  getPreflightHardware: async () => ({ vramGB: state.vramGB, ramGB: 32 }),
}));

const { applySdGenerationPreflight } = await import('./sdimage-preflight');

const REQ: SdGenerationRequest = { operation: 'txt2img', prompt: 'a red fox', modelId: 'flux-schnell-q4' };

describe('applySdGenerationPreflight — I1 offload plan', () => {
  beforeEach(() => {
    state.vramGB = 15;
  });

  it('Flux 1024² on a 16 GB T4 gets --clip-on-cpu + --vae-on-cpu', async () => {
    const { request, autoOffloadEnabled, autoMemoryMoves } = await applySdGenerationPreflight(REQ);
    expect(autoOffloadEnabled).toBe(true);
    expect(autoMemoryMoves).toEqual(['text-encoder-cpu', 'vae-cpu']);
    expect(request.clipOnCpu).toBe(true);
    expect(request.vaeOnCpu).toBe(true);
    expect(request.offloadToCpu).toBeUndefined();
  });

  it('Flux 1024² on a 24 GB A10G gets --clip-on-cpu only', async () => {
    state.vramGB = 23028 / 1024;
    const { request, autoOffloadEnabled, autoMemoryMoves } = await applySdGenerationPreflight(REQ);
    expect(autoOffloadEnabled).toBe(true);
    expect(autoMemoryMoves).toEqual(['text-encoder-cpu']);
    expect(request.clipOnCpu).toBe(true);
    expect(request.vaeOnCpu).toBeUndefined();
  });

  it('unknown VRAM leaves the request as it is', async () => {
    state.vramGB = null;
    const { request, autoOffloadEnabled, autoMemoryMoves } = await applySdGenerationPreflight(REQ);
    expect(autoOffloadEnabled).toBe(false);
    expect(autoMemoryMoves).toEqual([]);
    expect(request).toEqual(REQ);
  });

  it('a request with its own offload choice is left alone', async () => {
    const own = { ...REQ, vaeOnCpu: true };
    const { request, autoOffloadEnabled, autoMemoryMoves } = await applySdGenerationPreflight(own);
    expect(autoOffloadEnabled).toBe(false);
    expect(autoMemoryMoves).toEqual([]);
    expect(request).toEqual(own);
  });
});
