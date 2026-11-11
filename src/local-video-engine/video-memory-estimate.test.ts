import { describe, expect, it } from 'vitest';
import { estimatePeakVramGiB } from '@shared/model-library/offload-plan';
import { estimateVideoMemory, planVideoOffload, type VideoMemoryInput } from './video-memory-estimate';

const GIB = 1024 ** 3;
const T4 = 15;
const A10G = 22.5;

/** The Videos panel defaults (5 s, 16:9) the GPU e2e test ran (V1). */
const wan13: VideoMemoryInput = { family: 'wan21', modelSizeBytes: 0.9 * GIB, width: 832, height: 480, frames: 81 };
const wan14: VideoMemoryInput = { ...wan13, modelSizeBytes: 9.6 * GIB };
const wan5: VideoMemoryInput = { family: 'wan22', modelSizeBytes: 3.1 * GIB, width: 1280, height: 704, frames: 121 };

const NONE = { offloadToCpu: false, clipOnCpu: false, vaeOnCpu: false };

describe('estimateVideoMemory (V1)', () => {
  it('reproduces the measured failures: the untiled default clip is over 24 GB for every Wan model', () => {
    for (const input of [wan13, wan14, wan5]) {
      const budget = estimateVideoMemory(input);
      expect(budget).not.toBeNull();
      expect(estimatePeakVramGiB(budget!, NONE)).toBeGreaterThan(A10G - 0.75);
    }
  });

  it('has no figure for uncalibrated families (LTX, LingBot keep their argv)', () => {
    expect(estimateVideoMemory({ ...wan13, family: 'ltx' })).toBeNull();
    expect(planVideoOffload({ ...wan13, family: 'lingbot' }, T4)).toBeNull();
  });
});

describe('planVideoOffload (V1)', () => {
  it('Wan 2.1 1.3B default clip: --vae-tiling on the T4 and on the A10G', () => {
    for (const vram of [T4, A10G]) {
      const plan = planVideoOffload(wan13, vram)!;
      expect(plan.level).toBe('fits');
      expect(plan.flags).toEqual({ ...NONE, vaeTiling: true });
    }
  });

  it('Wan 2.2 5B default clip: tiling on 24 GB, text encoder on the CPU too on the T4', () => {
    expect(planVideoOffload(wan5, A10G)!.flags).toEqual({ ...NONE, vaeTiling: true });
    expect(planVideoOffload(wan5, T4)!.flags).toEqual({ ...NONE, clipOnCpu: true, vaeTiling: true });
  });

  it('Wan 2.1 14B default clip on 24 GB: tiling, the decode stays on the GPU', () => {
    const plan = planVideoOffload(wan14, A10G)!;
    expect(plan.level).toBe('fits');
    expect(plan.flags.vaeTiling).toBe(true);
    expect(plan.flags.vaeOnCpu).toBe(false);
  });

  it('never plans the VAE on the CPU, even when nothing fits', () => {
    const plan = planVideoOffload(wan14, 6)!;
    expect(plan.level).toBe('over');
    expect(plan.flags).toEqual({ offloadToCpu: true, clipOnCpu: true, vaeOnCpu: false, vaeTiling: true });
  });

  it('a short small clip that fits gets no flags; unknown VRAM gets none either', () => {
    const small: VideoMemoryInput = { ...wan13, width: 480, height: 480, frames: 33 };
    expect(planVideoOffload(small, A10G)!.flags).toEqual(NONE);
    const unknown = planVideoOffload(wan13, null)!;
    expect(unknown.level).toBe('unknown');
    expect(unknown.flags).toEqual(NONE);
  });
});
