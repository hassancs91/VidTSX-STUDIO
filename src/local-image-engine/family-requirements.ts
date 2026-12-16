import type { SdModelFamily } from './types';

// Per-family hardware floors (VRAM/RAM preflight).

/**
 * Realistic per-family memory floors used by the VRAM/RAM preflight
 * (see {@link evaluateFit}). These are *floors* — the actual estimate is
 * `max(minVramGB, modelFileSize + activation overhead)`, so a big quantization
 * is driven by its file size while a small one can't dip below the family floor.
 *
 * The floor captures memory the file size alone understates: SD3/FLUX keep large
 * T5/Qwen text encoders resident alongside the transformer, so even a small quant
 * needs more VRAM than its file implies. Custom imports without a per-model
 * requirement inherit their family's floor.
 */
/**
 * `countEncoders`: the fit check grades the main file PLUS the declared text
 * encoder sizes (T02). Set where the encoder is bigger than the model, so a
 * main-file-only verdict would read "Fits" on a card the run does not fit.
 */
export interface FamilyRequirement {
  minVramGB: number;
  minRamGB: number;
  countEncoders?: boolean;
  /**
   * Set (to the model name the message uses) where the floors are MEASURED
   * minimums (T04): below them Generate is refused with a message naming what
   * is missing, instead of offering an offload that cannot work.
   */
  hardFloorLabel?: string;
  /** With a hard floor: the card size from which the RAM floor is waived (see `HardFloor`). */
  ramFloorWaivedAtVramGB?: number;
}

export const FAMILY_REQUIREMENTS: Record<SdModelFamily, FamilyRequirement> = {
  sd15: { minVramGB: 2, minRamGB: 4 },
  sdxl: { minVramGB: 4, minRamGB: 8 },
  // SD3.x bundles a large T5 text encoder in the all-in-one checkpoint.
  sd3: { minVramGB: 6, minRamGB: 16 },
  // FLUX.1 loads clip_l + t5xxl companions in addition to the transformer.
  flux1: { minVramGB: 6, minRamGB: 16 },
  // FLUX.2 loads a Qwen3 LLM text encoder + VAE alongside the transformer.
  flux2: { minVramGB: 5, minRamGB: 12 },
  // MOSS-Image: Qwen3.5 9B encoder (5.7 GB) + 5B transformer. Measured floors
  // (T04, internal/release-1.6/moss-image-measurements.md): the 6 GB laptop runs it
  // (text encoder on the CPU, ~3.0 GiB GPU); with the encoder on the CPU or the
  // weights offloaded, sd-cli itself holds 5.5-9.7 GB of RAM, so 16 GB. From a
  // 12 GB card the plan keeps the encoder on the GPU (1.08 GB of RAM on the
  // T4), so the RAM floor is waived there (T77).
  moss: { minVramGB: 6, minRamGB: 16, countEncoders: true, hardFloorLabel: 'MOSS-Image', ramFloorWaivedAtVramGB: 12 },
};
