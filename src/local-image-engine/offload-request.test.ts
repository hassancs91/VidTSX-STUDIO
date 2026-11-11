import { describe, expect, it } from 'vitest';
import { applySdOffloadPlan } from './offload-request';
import { buildArgs } from './sd-cli-runner';
import { estimateSdMemory } from './memory-estimate';
import { estimatePeakVramGiB, planOffload } from '@shared/model-library/offload-plan';
import type { ResolvedSdModel, SdGenerationRequest } from './types';

// Real file sizes of the catalog's Flux.1 Schnell Q4 set (model-registry / family-presets).
const FLUX_FILES: Record<string, number> = {
  'D:\\models\\flux1-schnell-q4_0.gguf': 6_884_606_880,
  'D:\\models\\clip_l.safetensors': 246_144_152,
  'D:\\models\\t5xxl_fp8_e4m3fn.safetensors': 4_893_934_904,
  'D:\\models\\ae.safetensors': 335_304_388,
  'D:\\models\\v1-5-pruned-emaonly.safetensors': 686_000_000,
  'D:\\models\\sdxl_lightning_4step.q8_0.gguf': 4_098_988_672,
};
const sizeOf = (p: string): number => FLUX_FILES[p] ?? 0;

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

const SD15: ResolvedSdModel = {
  modelId: 'sd15',
  modelFilePath: 'D:\\models\\v1-5-pruned-emaonly.safetensors',
  family: 'sd15',
  defaults: { width: 512, height: 512, steps: 20, cfgScale: 7, sampler: 'euler_a' },
  capabilities: { txt2img: true, img2img: true, reference: true },
  companionPaths: {},
};

const SDXL_LIGHTNING: ResolvedSdModel = {
  ...SD15,
  modelId: 'sdxl-lightning',
  modelFilePath: 'D:\\models\\sdxl_lightning_4step.q8_0.gguf',
  family: 'sdxl',
  defaults: { width: 1024, height: 1024, steps: 4, cfgScale: 1, sampler: 'lcm' },
};

const REQ: SdGenerationRequest = { operation: 'txt2img', prompt: 'a red fox' };

// nvidia-smi totals / 1024, as system-info reports them.
const T4 = 15360 / 1024; // 15.0 — the Planet test machine
const GPU_16 = 16376 / 1024; // RTX 4080-class 16 GB
const A10G = 23028 / 1024; // 22.5 — the Flame test machine
const GPU_24 = 24564 / 1024; // RTX 4090-class 24 GB

function offloadArgs(resolved: ResolvedSdModel, vram: number | null, request = REQ): string[] {
  const { request: planned } = applySdOffloadPlan(resolved, request, sizeOf, vram);
  return buildArgs(resolved, planned, 'out.png').filter(
    (a) => a.endsWith('-on-cpu') || a === '--offload-to-cpu' || a === '--vae-tiling',
  );
}

describe('I1 — Flux.1 Schnell Q4 1024² gets the offload flags it needs', () => {
  it('counts the fp8 t5xxl as f16 (≈ the 9.1 GiB of encoders sd-cli reported)', () => {
    const input = { family: 'flux1' as const, model: { fileName: 'flux1-schnell-q4_0.gguf', sizeBytes: 6_884_606_880 },
      companions: [
        { kind: 't5xxl' as const, fileName: 't5xxl_fp8_e4m3fn.safetensors', sizeBytes: 4_893_934_904 },
        { kind: 'clip_l' as const, fileName: 'clip_l.safetensors', sizeBytes: 246_144_152 },
      ], width: 1024, height: 1024 };
    const budget = estimateSdMemory(input);
    expect(budget.textEncoders.weightsGiB).toBeGreaterThan(9);
    expect(budget.textEncoders.weightsGiB).toBeLessThan(9.6);
    expect(budget.diffusion.weightsGiB).toBeCloseTo(6.41, 1);
  });

  it('the app\'s old argv (no flag) is over both test GPUs — the measured OOM', () => {
    const budget = estimateSdMemory({ family: 'flux1', model: { fileName: 'flux1-schnell-q4_0.gguf', sizeBytes: 6_884_606_880 },
      companions: [
        { kind: 'clip_l', fileName: 'clip_l.safetensors', sizeBytes: 246_144_152 },
        { kind: 't5xxl', fileName: 't5xxl_fp8_e4m3fn.safetensors', sizeBytes: 4_893_934_904 },
        { kind: 'vae', fileName: 'ae.safetensors', sizeBytes: 335_304_388 },
      ], width: 1024, height: 1024 });
    const none = { offloadToCpu: false, clipOnCpu: false, vaeOnCpu: false };
    expect(estimatePeakVramGiB(budget, none)).toBeGreaterThan(A10G);
  });

  it('16 GB (T4 15.0 GiB): --clip-on-cpu --vae-on-cpu (the combination that worked, 489 s)', () => {
    expect(offloadArgs(FLUX, T4)).toEqual(['--clip-on-cpu', '--vae-on-cpu']);
  });

  it('16 GB consumer card: --clip-on-cpu --vae-on-cpu', () => {
    expect(offloadArgs(FLUX, GPU_16)).toEqual(['--clip-on-cpu', '--vae-on-cpu']);
  });

  it('24 GB (A10G 22.5 GiB): --clip-on-cpu only, the VAE stays on the GPU', () => {
    expect(offloadArgs(FLUX, A10G)).toEqual(['--clip-on-cpu']);
  });

  it('24 GB consumer card: --clip-on-cpu only', () => {
    expect(offloadArgs(FLUX, GPU_24)).toEqual(['--clip-on-cpu']);
  });

  it('a 32 GB card runs everything on the GPU (no flag)', () => {
    expect(offloadArgs(FLUX, 32607 / 1024)).toEqual([]);
  });

  it('a smaller size needs less: 512² on 16 GB keeps the VAE on the GPU', () => {
    expect(offloadArgs(FLUX, GPU_16, { ...REQ, width: 512, height: 512 })).toEqual(['--clip-on-cpu']);
  });

  it('an 8 GB card gets the full offload (best try)', () => {
    const plan = applySdOffloadPlan(FLUX, REQ, sizeOf, 8192 / 1024);
    expect(plan.plan.level).toBe('over');
    expect(offloadArgs(FLUX, 8192 / 1024)).toEqual(['--offload-to-cpu', '--clip-on-cpu', '--vae-on-cpu']);
  });

  it('unknown VRAM adds nothing (never guess)', () => {
    const planned = applySdOffloadPlan(FLUX, REQ, sizeOf, null);
    expect(planned.plan.level).toBe('unknown');
    expect(planned.applied).toBe(false);
    expect(offloadArgs(FLUX, null)).toEqual([]);
  });

  it('a request that already chose a flag is left alone', () => {
    const own = { ...REQ, offloadToCpu: true };
    const planned = applySdOffloadPlan(FLUX, own, sizeOf, T4);
    expect(planned.applied).toBe(false);
    expect(planned.request).toBe(own);
  });
});

describe('I1 — models that fit keep their argv unchanged', () => {
  it('SD 1.5 at 512² on a 4 GB card: no flag', () => {
    const planned = applySdOffloadPlan(SD15, REQ, sizeOf, 4096 / 1024);
    expect(planned.applied).toBe(false);
    expect(offloadArgs(SD15, 4096 / 1024)).toEqual([]);
  });

  it('SD 1.5 at 512² img2img on a 4 GB card: no flag', () => {
    expect(offloadArgs(SD15, 4096 / 1024, { ...REQ, operation: 'img2img', sourceImagePath: 'src.png' })).toEqual([]);
  });

  it('the planner picks the first ladder step that fits', () => {
    const budget = {
      textEncoders: { weightsGiB: 1, computeGiB: 0 },
      diffusion: { weightsGiB: 2, computeGiB: 1 },
      vae: { weightsGiB: 0.2, computeGiB: 0.5 },
    };
    expect(planOffload(budget, 8).flags).toEqual({ offloadToCpu: false, clipOnCpu: false, vaeOnCpu: false });
    expect(planOffload(budget, 8).level).toBe('fits');
  });
});

describe('I3 + I2 — SDXL Lightning 1024² (txt2img ×4, img2img edit) on 16 GB cards', () => {
  const EDIT: SdGenerationRequest = { ...REQ, operation: 'img2img', sourceImagePath: 'teapot.png', strength: 0.75 };

  it('the old argv (no flag) is over a 16 GB card: the measured edge OOM', () => {
    const budget = estimateSdMemory({ family: 'sdxl', model: { fileName: 'sdxl_lightning_4step.q8_0.gguf', sizeBytes: 4_098_988_672 },
      companions: [], width: 1024, height: 1024 });
    const none = { offloadToCpu: false, clipOnCpu: false, vaeOnCpu: false };
    expect(estimatePeakVramGiB(budget, none)).toBeGreaterThan(GPU_16 - 0.75);
    expect(estimatePeakVramGiB(budget, none)).toBeLessThan(A10G - 0.75); // passed 4/4 on the A10G
  });

  it('txt2img on the T4 (15.0 GiB): --vae-tiling only (decode stays on the GPU)', () => {
    expect(offloadArgs(SDXL_LIGHTNING, T4)).toEqual(['--vae-tiling']);
  });

  it('txt2img on a 16 GB consumer card: --vae-tiling', () => {
    expect(offloadArgs(SDXL_LIGHTNING, GPU_16)).toEqual(['--vae-tiling']);
  });

  it('img2img edit on the T4 and on a 16 GB card: --vae-tiling', () => {
    expect(offloadArgs(SDXL_LIGHTNING, T4, EDIT)).toEqual(['--vae-tiling']);
    expect(offloadArgs(SDXL_LIGHTNING, GPU_16, EDIT)).toEqual(['--vae-tiling']);
  });

  it('every image of a bulk ×4 gets the same plan (one sd-cli process per image)', () => {
    for (let i = 0; i < 4; i++) {
      expect(offloadArgs(SDXL_LIGHTNING, GPU_16, { ...REQ, seed: 42 + i })).toEqual(['--vae-tiling']);
    }
  });

  it('24 GB (A10G 22.5 GiB and a 24 GB card): no flag, txt2img and img2img', () => {
    expect(offloadArgs(SDXL_LIGHTNING, A10G)).toEqual([]);
    expect(offloadArgs(SDXL_LIGHTNING, GPU_24)).toEqual([]);
    expect(offloadArgs(SDXL_LIGHTNING, A10G, EDIT)).toEqual([]);
    expect(offloadArgs(SDXL_LIGHTNING, GPU_24, EDIT)).toEqual([]);
  });

  it('SDXL at 768² on a 16 GB card fits untiled', () => {
    expect(offloadArgs(SDXL_LIGHTNING, GPU_16, { ...REQ, width: 768, height: 768 })).toEqual([]);
  });

  it('an 8 GB card tiles the 1024² decode too', () => {
    const planned = applySdOffloadPlan(SDXL_LIGHTNING, REQ, sizeOf, 8192 / 1024);
    expect(planned.plan.level).toBe('fits');
    expect(offloadArgs(SDXL_LIGHTNING, 8192 / 1024)).toEqual(['--vae-tiling']);
  });

  it('a user-set --vae-tiling is the user\'s choice and left alone', () => {
    const own = { ...REQ, vaeTiling: true };
    const planned = applySdOffloadPlan(SDXL_LIGHTNING, own, sizeOf, T4);
    expect(planned.applied).toBe(false);
    expect(planned.request).toBe(own);
  });

  it('Flux keeps I1\'s plan: tiling is not offered to a family without a measured tiled decode', () => {
    expect(offloadArgs(FLUX, T4)).toEqual(['--clip-on-cpu', '--vae-on-cpu']);
    expect(offloadArgs(FLUX, GPU_24)).toEqual(['--clip-on-cpu']);
  });
});
