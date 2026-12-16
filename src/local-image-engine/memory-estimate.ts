/**
 * Image-model memory estimate for the offload planner (bug I1). Pure: file
 * names + sizes + resolution in, a per-stage {@link MemoryBudget} out.
 *
 * Weights = file sizes, except fp8 safetensors: the Vulkan sd-cli has no fp8
 * type and converts them to f16 on load, doubling them in VRAM (measured on
 * Flux: t5xxl_fp8_e4m3fn 4.9 GB on disk → text encoders 9,318 MiB in VRAM).
 *
 * Compute buffers scale with the pixel count. Only families measured on a real
 * GPU carry a calibration; every other family keeps the fit badge's flat
 * activation overhead and no decode term, so its argv doesn't change until it
 * is measured (`flux1` from I1, `sdxl` from I3/I2).
 */
import type { MemoryBudget } from '@shared/model-library/offload-plan';
import type { CompanionRequirement, SdModelFamily } from './types';

const GIB = 1024 ** 3;
/** Same flat sampling overhead the fit badge uses (`fit.ts` ACTIVATION_OVERHEAD_GB). */
const DEFAULT_SAMPLING_GIB = 1.5;

/** Compute buffers of a family at 1 MP (1024²), GiB; scaled linearly by pixels. */
export interface SdComputeProfile {
  samplingGiBPerMP: number;
  decodeGiBPerMP: number;
  encodeGiB: number;
  /**
   * VAE compute with `--vae-tiling` (sd-cli's default 32×32-latent tiles, i.e.
   * 256² px, so it doesn't scale with the image size). Absent = tiling is not
   * offered for the family (no figure to plan with).
   */
  tiledDecodeGiB?: number;
}

/**
 * Measured calibrations (GPU e2e test, 2026-11-10/11):
 * - flux1 sampling: 1024² on the A10G peaked at 20.6 GiB with 15.7 GiB of
 *   weights resident → ≤ ~4.5 GiB incl. the context; 4 GiB/MP.
 * - flux1 decode: the FLUX.1 AE decoder has the SD/SDXL VAE decoder's widths;
 *   the SDXL Lightning 1024² decode peaked at 14.8 GiB with ~3.8 GiB of weights
 *   (T4 + A10G) → ~10.5 GiB/MP. Flux at the app's defaults (15.7 GiB weights)
 *   then needs ~26 GiB: the OOM seen on both the 15 GiB T4 and the 22.5 GiB A10G.
 * - flux1 T5 encode: small next to the weights; 0.5 GiB.
 * - sdxl (I3/I2, SDXL Lightning Q8 all-in-one, 3.8 GiB of weights, 1024²):
 *   nvidia-smi peaks 15,194 MiB txt2img / 15,303 MiB img2img (A10G, idle
 *   ~0.46 GiB included), and on the 15.0 GiB T4 the runs OOMed at the decode
 *   about every other image while sampling 14.7–15.0 GiB → the run's own need
 *   sits at ~14.5–14.6 GiB with ±0.5 GiB run to run (1 Hz sampling misses the
 *   spike). Decode = 10.75 GiB/MP to that edge + 1.0 GiB/MP so "fits" means
 *   fits every time, not every other time: 1024² is then over every 16 GB card
 *   and under every 20/24 GB one. The img2img VAE encode runs before the decode
 *   and is smaller (measured +0.1 GiB on the whole run), so the decode term
 *   covers the edit path. Sampling ~2 GiB/MP (it never OOMed).
 * - sdxl tiled: unmeasured; a 256² tile at the decode rate is ~0.7 GiB,
 *   doubled for tile overlap/blend buffers → 1.5 GiB.
 */
/**
 * MOSS-Image (T04, internal/release-1.6/moss-image-measurements.md): CUDA 12
 * sd-cli on the T4, Q4_0 at 1024². sd-cli's own buffer log: MOSS sampling
 * compute 587 MiB, Qwen3.5 encode 8 MiB, FLUX.2 VAE decode 2,816 MiB. On top,
 * nvidia-smi shows ~0.45 GiB of context while sampling and ~0.8 GiB more at the
 * decode, so sampling = 1.0 GiB/MP and decode = 3.5 GiB/MP. Planned vs measured:
 * all on the GPU 12.2 vs 11.3 GiB; text encoder on the CPU 6.9 vs 6.7 GiB.
 * Tiled decode (`--vae-tiling`, 49 tiles of 256²): 176 MiB of buffer, run
 * peak = the sampling stage → 0.5 GiB, and the decode took 6 s. (The Vulkan build's decode is far smaller: the 6 GB
 * laptop peaked at ~3.0 GiB in all; the CUDA figures are the safe side.)
 */
const MOSS_COMPUTE: SdComputeProfile = { samplingGiBPerMP: 1, decodeGiBPerMP: 3.5, encodeGiB: 0, tiledDecodeGiB: 0.5 };

export const SD_COMPUTE_PROFILES: Partial<Record<SdModelFamily, SdComputeProfile>> = {
  flux1: { samplingGiBPerMP: 4, decodeGiBPerMP: 10.5, encodeGiB: 0.5 },
  sdxl: { samplingGiBPerMP: 2, decodeGiBPerMP: 11.75, encodeGiB: 0, tiledDecodeGiB: 1.5 },
  moss: MOSS_COMPUTE,
};

export interface SdMemoryFile {
  fileName: string;
  sizeBytes: number;
}

export interface SdMemoryInput {
  family: SdModelFamily;
  /** All-in-one checkpoint: encoders + VAE are inside the model file. */
  allInOne?: boolean;
  model: SdMemoryFile;
  companions: Array<SdMemoryFile & { kind: CompanionRequirement['kind'] }>;
  width: number;
  height: number;
}

const FP8_NAME = /fp8|e4m3|e5m2/i;

/** VRAM a weights file takes once loaded, GiB (fp8 → f16 doubles it). */
export function loadedWeightsGiB(file: SdMemoryFile): number {
  const factor = FP8_NAME.test(file.fileName) ? 2 : 1;
  return (Math.max(0, file.sizeBytes) * factor) / GIB;
}

/** True when the family's compute buffers are calibrated from measurements. */
export function isCalibratedFamily(family: SdModelFamily): boolean {
  return SD_COMPUTE_PROFILES[family] !== undefined;
}

/** Per-stage memory a generation needs (see the module comment). */
export function estimateSdMemory(input: SdMemoryInput): MemoryBudget {
  const mp = (Math.max(1, input.width) * Math.max(1, input.height)) / (1024 * 1024);
  const profile = SD_COMPUTE_PROFILES[input.family];
  const sampling = profile ? profile.samplingGiBPerMP * mp : DEFAULT_SAMPLING_GIB;
  const decode = profile ? profile.decodeGiBPerMP * mp : 0;
  const encode = profile ? profile.encodeGiB : 0;

  let encodersGiB = 0;
  let vaeGiB = 0;
  if (!input.allInOne) {
    for (const companion of input.companions) {
      const gib = loadedWeightsGiB(companion);
      if (companion.kind === 'vae') vaeGiB += gib;
      else encodersGiB += gib;
    }
  }

  return {
    textEncoders: { weightsGiB: encodersGiB, computeGiB: encodersGiB > 0 ? encode : 0 },
    diffusion: { weightsGiB: loadedWeightsGiB(input.model), computeGiB: sampling },
    vae: {
      weightsGiB: vaeGiB,
      computeGiB: decode,
      ...(profile?.tiledDecodeGiB !== undefined ? { tiledComputeGiB: Math.min(decode, profile.tiledDecodeGiB) } : {}),
    },
  };
}
