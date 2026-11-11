import { beforeEach, describe, expect, it, vi } from 'vitest';
import { evaluateFit } from '@shared/model-library/fit';
import { VIDEO_MODEL_CATALOG } from '../../local-video-engine/model-registry';

const hw = vi.hoisted(() => ({ vramGB: 6 as number | null, ramGB: 32 }));

vi.mock('./system-info', () => ({ getPreflightHardware: async () => hw }));
vi.mock('./sdimage-preflight', () => ({
  fitFor: (req: Parameters<typeof evaluateFit>[0], h: { vramGB: number | null; ramGB: number }) => evaluateFit(req, h),
}));
vi.mock('../../logging/log-engine', () => ({
  logEngine: { createLogger: () => ({ info: vi.fn(), warn: vi.fn(), error: vi.fn(), debug: vi.fn() }) },
}));
vi.mock('./sdvideo-library', async () => {
  const { VIDEO_MODEL_CATALOG: catalog } = await import('../../local-video-engine/model-registry');
  const installed = catalog
    .filter((p) => p.id === 'wan21-t2v-1.3b-q4')
    .map((p) => ({ id: p.id, sizeBytes: p.sizeBytes, meta: p.meta }));
  return {
    getLastVideoScan: () => ({ installed }),
    scanVideoLibrary: async () => ({ installed }),
    videoProfileById: (id: string) => catalog.find((p) => p.id === id),
  };
});

import { applySdVideoPreflight } from './sdvideo-preflight';

const MODEL_ID = 'wan21-t2v-1.3b-q4';

describe('applySdVideoPreflight — Wan minimums vs the clip plan (V1 part 2)', () => {
  beforeEach(() => {
    hw.vramGB = 6;
  });

  it('the 1.3B minimum now sits above 6 GB (sized for the 5 s default clip)', () => {
    expect(VIDEO_MODEL_CATALOG.find((p) => p.id === MODEL_ID)?.requirements?.minVramGB).toBeGreaterThan(6);
  });

  it('a short clip that fits a 6 GB card runs without forced offload (the verified laptop run)', async () => {
    const out = await applySdVideoPreflight({ modelId: MODEL_ID, prompt: 'p', width: 480, height: 480, frames: 33 });
    expect(out.offloadToCpu).toBeUndefined();
    expect(out.vaeOnCpu).toBeUndefined();
  });

  it('the 5 s default clip on a 6 GB card gets the plan (offload + clip + tiling, never a CPU VAE)', async () => {
    const out = await applySdVideoPreflight({ modelId: MODEL_ID, prompt: 'p', width: 832, height: 480, frames: 81 });
    expect(out).toMatchObject({ offloadToCpu: true, clipOnCpu: true, vaeTiling: true });
    expect(out.vaeOnCpu).toBeUndefined();
  });
});
