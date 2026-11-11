/**
 * Video-model memory estimate + offload plan for the sd-cli video runner
 * (bug V1). Pure: family + model file size + clip size in, a per-stage
 * {@link MemoryBudget} and a {@link OffloadPlan} out — the same planner the
 * image runner uses (I1/I3), with a video ladder.
 *
 * A Wan VAE decode builds its compute graph over every frame at once, so the
 * decode buffer scales with width × height × frames ("MP·frames"). Measured on
 * the GPU e2e test (Flame, A10G 24 GB, panel defaults, 2026-11-11):
 * - wan21 (2.1 VAE, 8× spatial): the 1.3B Q4 clip 832×480×81 (30.9 MP·frames)
 *   failed its GPU decode with ~7.1 GiB of weights resident and 22.5 GiB on
 *   the card → decode > 15.4 GiB → 0.6 GiB per MP·frame (with margin; the
 *   6 GB laptop's 33-frame 480² decode overflowed too). The 14B sampled at a
 *   21.4 GB peak (~15.2 GiB weights) → sampling ~0.2 GiB per MP·frame.
 * - wan22 (2.2 VAE, 16× spatial): the 5B clip 1280×704×121 (103 MP·frames)
 *   failed its decode with ~10.3 GiB resident → > 12.2 GiB → 0.15 per
 *   MP·frame; it sampled at ~13.7 GB → ~0.04 per MP·frame.
 * - umt5-xxl (both Wan families) takes 5.9 GiB once loaded (6 GB laptop).
 * Tiled decode (`--vae-tiling`, sd-cli's default 32×32-latent tiles) is NOT
 * measured: one tile's pixels × frames at the decode rate, × 1.5 for overlap.
 * LTX / LingBot have no calibration → no plan (their argv is unchanged).
 */
import {
  planOffload,
  type MemoryBudget,
  type OffloadFlags,
  type OffloadPlan,
} from '@shared/model-library/offload-plan';
import type { VideoModelFamily } from './types';

const GIB = 1024 ** 3;
const MP = 1024 * 1024;

export interface VideoComputeProfile {
  /** Loaded text-encoder weights (umt5-xxl), GiB. */
  textEncoderGiB: number;
  /** Loaded VAE weights, GiB. */
  vaeGiB: number;
  samplingGiBPerMPFrame: number;
  decodeGiBPerMPFrame: number;
  /** Pixels one VAE tile covers (32 latent px × the VAE's spatial factor, squared). */
  tilePixels: number;
}

export const VIDEO_COMPUTE_PROFILES: Partial<Record<VideoModelFamily, VideoComputeProfile>> = {
  wan21: { textEncoderGiB: 5.9, vaeGiB: 0.25, samplingGiBPerMPFrame: 0.2, decodeGiBPerMPFrame: 0.6, tilePixels: 256 * 256 },
  wan22: { textEncoderGiB: 5.9, vaeGiB: 1.4, samplingGiBPerMPFrame: 0.04, decodeGiBPerMPFrame: 0.15, tilePixels: 512 * 512 },
};

/** Tile overlap (sd-cli default 0.5) + blend buffers on top of one tile's decode. */
const TILE_OVERHEAD = 1.5;

/**
 * Video ladder, cheapest slowdown first. The VAE never moves to the CPU in a
 * plan: a CPU decode of a default Wan clip needs 26–64 GB of commit and hours
 * (V1), so it is never chosen silently. Tiling keeps the decode on the GPU.
 */
export const VIDEO_OFFLOAD_LADDER: readonly OffloadFlags[] = [
  { offloadToCpu: false, clipOnCpu: false, vaeOnCpu: false },
  { offloadToCpu: false, clipOnCpu: false, vaeOnCpu: false, vaeTiling: true },
  { offloadToCpu: false, clipOnCpu: true, vaeOnCpu: false, vaeTiling: true },
  { offloadToCpu: true, clipOnCpu: true, vaeOnCpu: false, vaeTiling: true },
];

export interface VideoMemoryInput {
  family: VideoModelFamily;
  modelSizeBytes: number;
  width: number;
  height: number;
  frames: number;
}

/** Per-stage memory of a clip, or null for an uncalibrated family. */
export function estimateVideoMemory(input: VideoMemoryInput): MemoryBudget | null {
  const profile = VIDEO_COMPUTE_PROFILES[input.family];
  if (!profile) return null;
  const pixels = Math.max(1, input.width) * Math.max(1, input.height);
  const frames = Math.max(1, input.frames);
  const mpFrames = (pixels * frames) / MP;
  const decode = profile.decodeGiBPerMPFrame * mpFrames;
  const tiled = profile.decodeGiBPerMPFrame * ((Math.min(pixels, profile.tilePixels) * frames) / MP) * TILE_OVERHEAD;
  return {
    textEncoders: { weightsGiB: profile.textEncoderGiB, computeGiB: 0.5 },
    diffusion: { weightsGiB: Math.max(0, input.modelSizeBytes) / GIB, computeGiB: profile.samplingGiBPerMPFrame * mpFrames },
    vae: { weightsGiB: profile.vaeGiB, computeGiB: decode, tiledComputeGiB: Math.min(decode, tiled) },
  };
}

/** The offload plan for a clip on a card with `vramGiB` (null = unknown → no flags). */
export function planVideoOffload(input: VideoMemoryInput, vramGiB: number | null | undefined): OffloadPlan | null {
  const budget = estimateVideoMemory(input);
  return budget ? planOffload(budget, vramGiB, VIDEO_OFFLOAD_LADDER) : null;
}
