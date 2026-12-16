// Licences (X54): a LoRA takes the licence of its ORIGIN, not of the re-pack repo (which states none).
// rCM (NVlabs/rcm), FastWan (FastVideo) and LightX2V (ModelTC / lightx2v) all state Apache-2.0.
import { LICENCES } from '@shared/model-library/licences';
import type { VideoCompanionRequirement, VideoModelMeta } from './types';

/**
 * Few-step LoRAs for the Wan models already in the catalogue (plan C2,
 * internal/v2-models/research/03-video-models.md §2). With its LoRA a model
 * samples in 3–4 steps at guidance 1 (one pass per step) in place of 20 steps
 * with guidance (40 passes).
 *
 * Every file name, size and sha256 below was read from the Hugging Face API
 * on 2026-11-17 (`/api/models/Kijai/WanVideo_comfy/tree/main/<folder>`:
 * `size` and `lfs.oid`), and each download URL answered 302 with the same
 * `X-Linked-Size` and `X-Linked-ETag`. Nothing was downloaded. The repo is
 * public and not gated.
 *
 * Wan 2.2 TI2V 5B is ONE model, so its LoRA is one file with a plain tag. The
 * high-noise / low-noise LoRA pairs belong to Wan 2.2 A14B, which the
 * catalogue does not list (two-file models).
 *
 * A model's catalogue entry takes the steps and guidance of its plan only
 * together with the LoRA companion (pinned by model-registry-c2.test.ts).
 */
export interface FewStepPlan {
  /** The LoRA the model needs for few-step sampling. */
  lora: VideoCompanionRequirement;
  /** Sampling steps with the LoRA. */
  steps: number;
  /** Guidance (CFG) with the LoRA: 1 = one pass per step. */
  cfgScale: number;
}

const SOURCE_URL = 'https://huggingface.co/Kijai/WanVideo_comfy';

// rCM, rank 64 — Wan 2.1 T2V 1.3B (both quantizations of the same model).
const WAN21_T2V_1_3B_LORA: VideoCompanionRequirement = {
  kind: 'lora',
  fileNames: ['Wan_2_1_T2V_1_3B_480p_rCM_lora_average_rank_64_bf16.safetensors'],
  sourceUrl: SOURCE_URL,
  licence: LICENCES.apache2,
  sizeLabel: '187 MB',
  downloadUrl:
    'https://huggingface.co/Kijai/WanVideo_comfy/resolve/main/LoRAs/rCM/Wan_2_1_T2V_1_3B_480p_rCM_lora_average_rank_64_bf16.safetensors',
  sizeBytes: 186_946_252,
  sha256: '1b6693d3bf6fd6cb0f504736f06c0b233122427b71b53ad38f01c921437ae8e9',
};

// FastWan full attention, rank 128 — Wan 2.2 TI2V 5B.
const WAN22_TI2V_5B_LORA: VideoCompanionRequirement = {
  kind: 'lora',
  fileNames: ['Wan2_2_5B_FastWanFullAttn_lora_rank_128_bf16.safetensors'],
  sourceUrl: SOURCE_URL,
  licence: LICENCES.apache2,
  sizeLabel: '661 MB',
  downloadUrl:
    'https://huggingface.co/Kijai/WanVideo_comfy/resolve/main/FastWan/Wan2_2_5B_FastWanFullAttn_lora_rank_128_bf16.safetensors',
  sizeBytes: 660_874_456,
  sha256: '79290493711b022e1c6e655d803715cd8a91a75cdb139856cad46f354e2f681c',
};

// LightX2V step + guidance distillation, rank 64 — Wan 2.1 T2V 14B.
const WAN21_T2V_14B_LORA: VideoCompanionRequirement = {
  kind: 'lora',
  fileNames: ['lightx2v_T2V_14B_cfg_step_distill_v2_lora_rank64_bf16.safetensors'],
  sourceUrl: SOURCE_URL,
  licence: LICENCES.apache2,
  sizeLabel: '631 MB',
  downloadUrl:
    'https://huggingface.co/Kijai/WanVideo_comfy/resolve/main/Lightx2v/lightx2v_T2V_14B_cfg_step_distill_v2_lora_rank64_bf16.safetensors',
  sizeBytes: 630_697_104,
  sha256: '37d49218544b9e0bfb8e831d1399f451fbc5068aff6474f42a90c928363c3573',
};

// LightX2V step + guidance distillation, rank 64 — Wan 2.1 I2V 14B 480p.
const WAN21_I2V_14B_480P_LORA: VideoCompanionRequirement = {
  kind: 'lora',
  fileNames: ['lightx2v_I2V_14B_480p_cfg_step_distill_rank64_bf16.safetensors'],
  sourceUrl: SOURCE_URL,
  licence: LICENCES.apache2,
  sizeLabel: '738 MB',
  downloadUrl:
    'https://huggingface.co/Kijai/WanVideo_comfy/resolve/main/Lightx2v/lightx2v_I2V_14B_480p_cfg_step_distill_rank64_bf16.safetensors',
  sizeBytes: 738_005_744,
  sha256: '85c4a61c30e0497aa44b91d93a893b624708461a56fe5485183b28fa07e2dfb3',
};

/** Few-step plan per catalogue model id (research 03 §2: steps and guidance per tier). */
export const FEW_STEP_PLANS: Readonly<Record<string, FewStepPlan>> = {
  'wan21-t2v-1.3b-q4': { lora: WAN21_T2V_1_3B_LORA, steps: 4, cfgScale: 1 },
  'wan21-t2v-1.3b-q8': { lora: WAN21_T2V_1_3B_LORA, steps: 4, cfgScale: 1 },
  'wan22-ti2v-5b-q4': { lora: WAN22_TI2V_5B_LORA, steps: 3, cfgScale: 1 },
  'wan21-t2v-14b-q4': { lora: WAN21_T2V_14B_LORA, steps: 4, cfgScale: 1 },
  'wan21-i2v-14b-480p-q4': { lora: WAN21_I2V_14B_480P_LORA, steps: 4, cfgScale: 1 },
};

function planFor(id: string): FewStepPlan {
  const plan = FEW_STEP_PLANS[id];
  if (!plan) throw new Error(`No few-step plan for the video model "${id}"`);
  return plan;
}

/** The entry's defaults with the plan's steps and guidance: a NEW object (the base is shared by several entries). */
export function fewStepDefaults(id: string, base: VideoModelMeta['defaults']): VideoModelMeta['defaults'] {
  const { steps, cfgScale } = planFor(id);
  return { ...base, steps, cfgScale };
}

/** The entry's companions plus the plan's LoRA: a NEW array (the base arrays are shared by several entries). */
export function withFewStepLora(
  id: string,
  base: readonly VideoCompanionRequirement[],
): VideoCompanionRequirement[] {
  return [...base, planFor(id).lora];
}
