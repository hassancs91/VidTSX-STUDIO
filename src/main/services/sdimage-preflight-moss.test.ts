/**
 * T04 — MOSS-Image's measured floors (6 GB GPU, 16 GB RAM): the catalogue card's
 * fit at 4 / 6 / 8 / 12 / 16 GB, and Generate refused below the floors with a
 * message that names what is missing.
 */
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { PreflightHardware } from './system-info';
import type { ResolvedSdModel, SdGenerationRequest } from '../../local-image-engine/types';

const DIR = 'D:\\models';
const MOSS: ResolvedSdModel = {
  modelId: 'moss-image-sft-q4',
  modelFilePath: `${DIR}\\MOSS-Image-SFT-Q4_0.gguf`,
  family: 'moss',
  defaults: { width: 1024, height: 1024, steps: 50, cfgScale: 3, sampler: 'euler' },
  capabilities: { txt2img: true, img2img: false, reference: false },
  useDiffusionModelFlag: true,
  companionPaths: {
    llm: `${DIR}\\Qwen3.5-9B-Q4_K_M.gguf`,
    vae: `${DIR}\\flux2-vae.safetensors`,
    tokenizer: `${DIR}\\tokenizer_qwen3.5.json`,
  },
};
const SIZES: Record<string, number> = {
  [MOSS.modelFilePath]: 3_327_400_800,
  [`${DIR}\\Qwen3.5-9B-Q4_K_M.gguf`]: 5_680_522_464,
  [`${DIR}\\flux2-vae.safetensors`]: 336_211_292,
  [`${DIR}\\tokenizer_qwen3.5.json`]: 19_989_325,
};

const hwState = vi.hoisted(() => ({ vramGB: 15 as number | null, ramGB: 15.8 as number | null }));

vi.mock('fs/promises', () => ({
  stat: vi.fn(async (p: string) => {
    const size = SIZES[p];
    if (size === undefined) throw new Error(`ENOENT ${p}`);
    return { size };
  }),
}));
vi.mock('../../local-image-engine', () => ({
  imageLocalEngine: {
    getActiveModelId: () => 'moss-image-sft-q4',
    tryResolve: (id: string) => (id === 'moss-image-sft-q4' || id === 'custom-moss' ? { ...MOSS, modelId: id } : null),
  },
}));
vi.mock('./sdimage-library', () => ({
  getLastScan: () => ({
    installed: [
      { id: 'moss-image-sft-q4', origin: 'profile', sizeBytes: 3_327_400_800, meta: { family: 'moss' } },
      { id: 'custom-moss', origin: 'custom', sizeBytes: 3_327_400_800, meta: { family: 'moss' } },
    ],
  }),
  scanImageLibrary: async () => ({ installed: [] }),
}));
vi.mock('./system-info', () => ({
  getPreflightHardware: async () => ({ vramGB: hwState.vramGB, ramGB: hwState.ramGB }),
}));

const { applySdGenerationPreflight, profileImageFit } = await import('./sdimage-preflight');
const { SD_MODEL_CATALOG } = await import('../../local-image-engine/model-registry');

const Q4 = SD_MODEL_CATALOG.find((p) => p.id === 'moss-image-sft-q4');
if (!Q4) throw new Error('moss-image-sft-q4 missing from the catalogue');

function hw(vramGB: number | null, ramGB: number | null = 15.8): PreflightHardware {
  return { vramGB, ramGB } as PreflightHardware;
}

describe('MOSS-Image Q4 card fit at the measured floors (T04)', () => {
  it('4 GB GPU: refused, the message names the graphics card', () => {
    const fit = profileImageFit(Q4, hw(4));
    expect(fit.level).toBe('wont-fit');
    expect(fit.canOffload).toBe(false);
    expect(fit.reason).toContain('a graphics card with at least 6 GB of memory (yours has 4 GB)');
  });

  it('6 GB GPU (the measured laptop): runs with the text encoder on the CPU and a tiled decode', () => {
    const fit = profileImageFit(Q4, hw(6));
    expect(fit.level).toBe('offload');
    expect(fit.run?.fits).toBe(true);
    expect(fit.run?.textEncoderOnCpu).toBe(true);
    expect(fit.run?.tiledDecode).toBe(true);
    expect(fit.run?.weightsInRam).toBe(false);
  });

  it('8 GB GPU: runs with the text encoder on the CPU', () => {
    const fit = profileImageFit(Q4, hw(8));
    expect(fit.level).toBe('offload');
    expect(fit.run?.textEncoderOnCpu).toBe(true);
  });

  it('12 GB GPU: everything on the GPU', () => {
    const fit = profileImageFit(Q4, hw(12));
    expect(fit.level).toBe('ok');
    expect(fit.run?.textEncoderOnCpu).toBe(false);
  });

  it('16 GB GPU (the measured T4): everything on the GPU', () => {
    const fit = profileImageFit(Q4, hw(16));
    expect(fit.level).toBe('ok');
    expect(fit.run?.textEncoderOnCpu).toBe(false);
  });

  it('a big GPU with 8 GB of system memory is not refused: nothing moves to RAM (T77)', () => {
    const fit = profileImageFit(Q4, hw(16, 7.8));
    expect(fit.level).toBe('ok');
  });

  it('a 6 GB GPU with 8 GB of system memory is refused for the RAM', () => {
    const fit = profileImageFit(Q4, hw(6, 7.8));
    expect(fit.level).toBe('wont-fit');
    expect(fit.reason).toContain('at least 16 GB of system memory (this computer has 7.8 GB)');
  });

  it('unknown hardware is not refused', () => {
    expect(profileImageFit(Q4, hw(null, null)).level).toBe('unknown');
  });
});

const REQ: SdGenerationRequest = { operation: 'txt2img', prompt: 'a red lighthouse', modelId: 'moss-image-sft-q4' };

describe('Generate for MOSS-Image (T04)', () => {
  beforeEach(() => {
    hwState.vramGB = 15;
    hwState.ramGB = 15.8;
  });

  it('on the T4 (15 GB) runs with nothing moved off the GPU', async () => {
    const { request, autoMemoryMoves } = await applySdGenerationPreflight(REQ);
    expect(autoMemoryMoves).toEqual([]);
    expect(request.clipOnCpu).toBeUndefined();
  });

  it('on a 6 GB card: text encoder on the CPU and a tiled decode (the CUDA decode alone is 2.8 GB)', async () => {
    hwState.vramGB = 6;
    const { request, autoMemoryMoves } = await applySdGenerationPreflight(REQ);
    expect(autoMemoryMoves).toEqual(['text-encoder-cpu', 'vae-tiling']);
    expect(request.offloadToCpu).toBeUndefined();
  });

  it('on an 8 GB card: only the text encoder moves to the CPU', async () => {
    hwState.vramGB = 8;
    const { autoMemoryMoves } = await applySdGenerationPreflight(REQ);
    expect(autoMemoryMoves).toEqual(['text-encoder-cpu']);
  });

  it('on a 12 GB card: everything on the GPU with a tiled decode', async () => {
    hwState.vramGB = 12;
    const { autoMemoryMoves } = await applySdGenerationPreflight(REQ);
    expect(autoMemoryMoves).toEqual(['vae-tiling']);
  });

  it('on a 4 GB card is refused with a plain message naming the GPU', async () => {
    hwState.vramGB = 4;
    await expect(applySdGenerationPreflight(REQ)).rejects.toThrow(
      "MOSS-Image can't run on this computer: it needs a graphics card with at least 6 GB of memory (yours has 4 GB).",
    );
  });

  it('with 8 GB of RAM on an 8 GB card is refused naming the system memory', async () => {
    hwState.vramGB = 8;
    hwState.ramGB = 7.8;
    await expect(applySdGenerationPreflight(REQ)).rejects.toThrow('at least 16 GB of system memory');
  });

  it('with 8 GB of RAM on the T4 (15 GB) runs: the RAM floor is waived from 12 GB (T77)', async () => {
    hwState.ramGB = 7.8;
    await expect(applySdGenerationPreflight(REQ)).resolves.toBeTruthy();
  });

  it('a custom import of the MOSS family gets the same floor', async () => {
    hwState.vramGB = 4;
    await expect(applySdGenerationPreflight({ ...REQ, modelId: 'custom-moss' })).rejects.toThrow(
      'a graphics card with at least 6 GB',
    );
  });
});
