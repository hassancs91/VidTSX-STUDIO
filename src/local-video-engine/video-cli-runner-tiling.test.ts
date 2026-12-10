/**
 * E2 — a tiled video decode is also tiled in time.
 *
 * `--vae-tiling` cuts the decode into spatial tiles; `--temporal-tiling`
 * ("enable temporal tiling for supported video VAE decode", engine
 * master-1106) cuts it into groups of frames, which is what keeps a Wan decode
 * away from a 20 GB spike. The runner sends the two together.
 */
import { describe, expect, it } from 'vitest';
import { buildVideoArgs } from './video-cli-runner';
import { RETRY_LADDER } from '../video-engine/providers/local-video-retry';
import type { ResolvedVideoModel, VideoGenerationRequest, VideoModelFamily } from './types';

const DEFAULTS = { width: 832, height: 480, frames: 33, fps: 16, steps: 20, cfgScale: 6.0, sampler: 'euler' };

function model(family: VideoModelFamily = 'wan21'): ResolvedVideoModel {
  return {
    modelId: 'wan21-t2v-1.3b-q4',
    modelFilePath: 'C:\\models\\video\\Wan2.1-T2V-1.3B-Q4_0.gguf',
    family,
    defaults: DEFAULTS,
    capabilities: { t2v: true, i2v: false },
    useDiffusionModelFlag: true,
    companionPaths: {
      t5xxl: 'C:\\models\\video\\umt5-xxl-encoder-Q3_K_S.gguf',
      vae: 'C:\\models\\video\\wan_2.1_vae.safetensors',
    },
  };
}

function req(overrides: Partial<VideoGenerationRequest> = {}): VideoGenerationRequest {
  return { modelId: 'wan21-t2v-1.3b-q4', prompt: 'a lovely cat', ...overrides };
}

function count(args: string[], flag: string): number {
  return args.filter((a) => a === flag).length;
}

describe('buildVideoArgs — temporal tiling (E2)', () => {
  it('sends --temporal-tiling right after --vae-tiling, each once', () => {
    const args = buildVideoArgs(model(), req({ vaeTiling: true }), 'o.webm');
    expect(count(args, '--vae-tiling')).toBe(1);
    expect(count(args, '--temporal-tiling')).toBe(1);
    expect(args[args.indexOf('--vae-tiling') + 1]).toBe('--temporal-tiling');
  });

  it('sends neither flag when the decode is not tiled', () => {
    const args = buildVideoArgs(model(), req({}), 'o.webm');
    expect(args).not.toContain('--vae-tiling');
    expect(args).not.toContain('--temporal-tiling');
  });

  it.each<VideoModelFamily>(['wan21', 'wan22', 'ltx'])('pairs the two flags for %s', (family) => {
    const args = buildVideoArgs(model(family), req({ vaeTiling: true }), 'o.webm');
    expect(args).toContain('--vae-tiling');
    expect(args).toContain('--temporal-tiling');
  });

  it('keeps the other memory flags as they were', () => {
    const args = buildVideoArgs(model(), req({ vaeTiling: true, clipOnCpu: true, offloadToCpu: true }), 'o.webm');
    expect(args).toContain('--offload-to-cpu');
    expect(args).toContain('--clip-on-cpu');
    expect(args).not.toContain('--vae-on-cpu');
  });

  it('gives every step of the retry ladder that tiles the decode a temporal tiling too (E5)', () => {
    const tiled = RETRY_LADDER.filter((rung) => rung.flags.vaeTiling);
    expect(tiled.length).toBeGreaterThan(0);
    for (const rung of tiled) {
      const args = buildVideoArgs(model(), req({ ...rung.flags }), 'o.webm');
      expect(args).toContain('--temporal-tiling');
    }
  });
});
