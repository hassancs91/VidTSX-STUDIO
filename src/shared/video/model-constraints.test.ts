import { describe, it, expect } from 'vitest';
import type { VideoModelInfoIpc } from '@shared/ipc/types';
import {
  availableModes,
  clampAspectRatio,
  clampDuration,
  clampMode,
  clampResolution,
  defaultDuration,
  estimatedCostUsd,
  isCostRateApproximate,
} from './model-constraints';
import { getVideoModel } from '@shared/presets/video-models';
import { estimateVideoClipCost, videoModelPriceTag } from '@shared/presets/video-model-prices';
import { modelRatePerSecond, toVideoModelInfo } from '../../video-engine/model-info';

function model(overrides: Partial<VideoModelInfoIpc> = {}): VideoModelInfoIpc {
  return {
    id: 'm',
    name: 'M',
    durations: { kind: 'discrete', values: [5, 10] },
    aspectRatios: ['16:9', '9:16'],
    supports: { audio: false, firstFrame: false, lastFrame: false, seed: true },
    ...overrides,
  };
}

describe('duration clamping', () => {
  it('snaps to the nearest published value on a discrete model', () => {
    const m = model({ durations: { kind: 'discrete', values: [4, 6, 8] } });
    expect(clampDuration(m, 7)).toBe(6);
    expect(clampDuration(m, 100)).toBe(8);
    expect(clampDuration(m, 1)).toBe(4);
  });

  it('holds a range model inside its bounds', () => {
    const m = model({ durations: { kind: 'range', min: 4, max: 30, auto: true } });
    expect(clampDuration(m, 12)).toBe(12);
    expect(clampDuration(m, 2)).toBe(4);
    expect(clampDuration(m, 45)).toBe(30);
  });

  it('defaults inside the model rather than to a fixed 5s', () => {
    expect(defaultDuration(model({ durations: { kind: 'range', min: 8, max: 20 } }))).toBe(8);
    expect(
      defaultDuration(model({ durations: { kind: 'discrete', values: [10, 15] } })),
    ).toBe(10);
  });
});

describe('aspect and resolution clamping', () => {
  it('keeps an allowed aspect and falls back to 16:9 then the first', () => {
    const m = model({ aspectRatios: ['21:9', '1:1'] });
    expect(clampAspectRatio(m, '1:1')).toBe('1:1');
    expect(clampAspectRatio(m, '4:3')).toBe('21:9');
    expect(clampAspectRatio(model(), '4:3')).toBe('16:9');
  });

  it('returns undefined when the endpoint has no resolution field', () => {
    expect(clampResolution(model(), '720p')).toBeUndefined();
  });

  it('falls back to the first published resolution — the model default', () => {
    const m = model({ resolutions: ['720p', '480p'] });
    expect(clampResolution(m, '480p')).toBe('480p');
    expect(clampResolution(m, '4k')).toBe('720p');
    expect(clampResolution(m, undefined)).toBe('720p');
  });
});

describe('modes follow the routes a model actually has', () => {
  it('offers only generate when there is no image or reference route', () => {
    expect(availableModes(model())).toEqual(['generate']);
  });

  it('adds frames and reference when the model supports them', () => {
    const m = model({
      supports: {
        audio: true,
        firstFrame: true,
        lastFrame: true,
        seed: true,
        references: { images: 9, videos: 3, audios: 3 },
      },
    });
    expect(availableModes(m)).toEqual(['generate', 'frames', 'reference']);
  });

  it('hides reference mode when every reference limit is zero', () => {
    const m = model({
      supports: {
        audio: false,
        firstFrame: true,
        lastFrame: false,
        seed: true,
        references: { images: 0, videos: 0, audios: 0 },
      },
    });
    expect(availableModes(m)).toEqual(['generate', 'frames']);
    expect(clampMode(m, 'reference')).toBe('generate');
    expect(clampMode(m, 'frames')).toBe('frames');
  });
});

describe('cost estimate', () => {
  const seedance = model({
    resolutions: ['720p', '480p'],
    pricePerSecondUsd: 0.47,
    pricePerSecondByResolutionUsd: { '480p': 0.22, '720p': 0.47 },
  });

  it('uses the rate published for the requested resolution', () => {
    expect(estimatedCostUsd(seedance, '480p', 4)).toBeCloseTo(0.88);
    expect(estimatedCostUsd(seedance, '720p', 4)).toBeCloseTo(1.88);
    expect(isCostRateApproximate(seedance, '480p')).toBe(false);
  });

  it('falls back to the headline rate and says so', () => {
    const m = model({ resolutions: ['720p', '480p'], pricePerSecondUsd: 0.3 });
    expect(estimatedCostUsd(m, '480p', 4)).toBeCloseTo(1.2);
    expect(isCostRateApproximate(m, '480p')).toBe(true);
  });

  it('returns null when the catalog carries no price at all', () => {
    expect(estimatedCostUsd(model(), undefined, 5)).toBeNull();
  });
});

// Bug P1: the Videos panel starts with "Generate audio" on, and Kling 3 bills
// audio extra — the estimate read $0.56 for a 5 s Kling 3 Pro clip that cost
// $0.84. The model info comes through the real catalog → IPC mapping.
describe('cost estimate with audio (P1)', () => {
  const info = (id: string): VideoModelInfoIpc => {
    const entry = getVideoModel(id);
    if (!entry) throw new Error(`no catalog entry ${id}`);
    return toVideoModelInfo(entry);
  };

  it('prices Kling 3 Pro at the audio rate when audio is on', () => {
    const kling = info('kling-3-pro');
    expect(estimatedCostUsd(kling, undefined, 5, true)).toBeCloseTo(0.84);
    expect(estimatedCostUsd(kling, undefined, 5, false)).toBeCloseTo(0.56);
    expect(estimatedCostUsd(kling, undefined, 5)).toBeCloseTo(0.56);
  });

  it('prices Kling 3 Standard at the audio rate when audio is on', () => {
    const kling = info('kling-3-standard');
    expect(estimatedCostUsd(kling, undefined, 10, true)).toBeCloseTo(1.26);
    expect(estimatedCostUsd(kling, undefined, 10, false)).toBeCloseTo(0.84);
  });

  it('leaves a model whose price does not depend on audio unchanged', () => {
    const veo = info('veo-3.1-fast');
    expect(estimatedCostUsd(veo, undefined, 8, true)).toBeCloseTo(1.2);
    expect(estimatedCostUsd(veo, undefined, 8, false)).toBeCloseTo(1.2);
    const seedance = info('seedance-2.5');
    expect(estimatedCostUsd(seedance, '480p', 4, true)).toBeCloseTo(0.88);
    const kling25 = info('kling-2.5-turbo-pro');
    expect(estimatedCostUsd(kling25, undefined, 5, true)).toBeCloseTo(0.35);
  });

  it('ignores an audio rate on a model that cannot make audio', () => {
    const m = model({ pricePerSecondUsd: 0.1, pricePerSecondWithAudioUsd: 0.2 });
    expect(estimatedCostUsd(m, undefined, 5, true)).toBeCloseTo(0.5);
  });

  it('logs the audio rate in the usage cost (engine side)', () => {
    const kling = toVideoModelInfo(getVideoModel('kling-3-pro')!);
    expect(modelRatePerSecond(kling, undefined, true)).toBeCloseTo(0.168);
    expect(modelRatePerSecond(kling, undefined, false)).toBeCloseTo(0.112);
    const veo = toVideoModelInfo(getVideoModel('veo-3.1-fast')!);
    expect(modelRatePerSecond(veo, undefined, true)).toBeCloseTo(0.15);
  });

  it('names the audio rate in the agent price text and the flow estimate', () => {
    expect(videoModelPriceTag(getVideoModel('kling-3-pro')!)).toBe('$0.112/s, $0.168/s with audio');
    expect(videoModelPriceTag(getVideoModel('veo-3.1-fast')!)).toBe('$0.15/s');
    expect(estimateVideoClipCost('kling-3-pro', 5, '', true)).toBeCloseTo(0.84);
    expect(estimateVideoClipCost('kling-3-pro', 5, '')).toBeCloseTo(0.56);
    expect(estimateVideoClipCost('hailuo-02', 6, '', true)).toBeCloseTo(0.27);
  });
});
