import { describe, expect, it } from 'vitest';
import type { VideoGenerationRequest as LocalVideoRequest } from '../../local-video-engine/types';
import { DECODE_OOM_GIVE_UP, OUT_OF_MEMORY, planLocalVideoRetry, RETRY_LADDER } from './local-video-retry';

const base: LocalVideoRequest = { modelId: 'wan', prompt: 'a cat', width: 832, height: 480, frames: 81, fps: 16 };
const sampling = { step: 10, totalSteps: 30, percent: 33 };
const decoding = { step: 30, totalSteps: 30, percent: 100 };

describe('planLocalVideoRetry (V1 retry ladder, pure)', () => {
  it('a decode out-of-memory takes the tiling rung first', () => {
    const d = planLocalVideoRetry({ request: base, retries: 0, progress: decoding, error: 'oom', code: OUT_OF_MEMORY });
    expect(d).toMatchObject({ kind: 'retry', retries: 1, stage: 'the decode', flags: { vaeTiling: true } });
    if (d.kind !== 'retry') return;
    expect(d.request).toEqual({ ...base, vaeTiling: true });
    expect(d.note).toContain(`Retry 1 of ${RETRY_LADDER.length}: decoding in tiles on the GPU`);
  });

  it('a sampling out-of-memory skips the decode-only rung and offloads', () => {
    const d = planLocalVideoRetry({ request: base, retries: 0, progress: sampling, error: 'oom', code: OUT_OF_MEMORY });
    expect(d).toMatchObject({ kind: 'retry', retries: 2, stage: 'sampling' });
    if (d.kind !== 'retry') return;
    expect(d.request).toMatchObject({ offloadToCpu: true, clipOnCpu: true, vaeTiling: true });
    expect(d.request.vaeOnCpu).toBeUndefined();
  });

  it('skips a rung the request already satisfies', () => {
    const d = planLocalVideoRetry({
      request: { ...base, vaeTiling: true },
      retries: 0,
      progress: decoding,
      error: 'oom',
      code: OUT_OF_MEMORY,
    });
    expect(d).toMatchObject({ kind: 'retry', retries: 2 });
  });

  it('a decode out-of-memory past the last rung fails with the give-up message (VAE never moved to the CPU)', () => {
    const d = planLocalVideoRetry({ request: base, retries: 2, progress: decoding, error: 'oom', code: OUT_OF_MEMORY });
    expect(d).toEqual({ kind: 'fail', outOfMemory: true, stage: 'the decode', error: DECODE_OOM_GIVE_UP });
  });

  it('keeps the engine message for a sampling OOM with no rung left, a user-chosen CPU VAE, and any other failure', () => {
    expect(planLocalVideoRetry({ request: base, retries: 2, progress: sampling, error: 'oom', code: OUT_OF_MEMORY })).toEqual(
      { kind: 'fail', outOfMemory: true, stage: 'sampling', error: 'oom' },
    );
    expect(
      planLocalVideoRetry({ request: { ...base, vaeOnCpu: true }, retries: 2, progress: decoding, error: 'oom', code: OUT_OF_MEMORY }),
    ).toMatchObject({ kind: 'fail', error: 'oom' });
    expect(planLocalVideoRetry({ request: base, retries: 0, progress: decoding, error: 'bad model', code: 'other' })).toEqual({
      kind: 'fail',
      outOfMemory: false,
      stage: 'the decode',
      error: 'bad model',
    });
  });
});
