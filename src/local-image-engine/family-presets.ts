import { LICENCES } from '@shared/model-library/licences';
import type { ImageParamField, ImageParamSchema } from '@shared/presets/image-model-params';
import type {
  CompanionRequirement,
  SdModelFamily,
  SdModelMeta,
} from './types';

/**
 * Family presets (design §3.2) — the starting point for custom imports and the
 * source of companion requirements / preflight links. Per-model `meta` on a
 * profile always overrides the preset; the Set-up dialog's `allInOne` toggle
 * clears companions and switches FLUX.1 to `-m`.
 */

// ─── Companion requirement definitions ─────────────────────────────────

// FLUX.1 companions — one-click download URLs verified HTTP-200 + exact
// Content-Length against the HuggingFace API (2026-07-22). Text encoders come
// from comfyanonymous/flux_text_encoders (Apache-2.0, ungated — the ecosystem
// standard). The official BFL VAE repo is GATED (login required), so the
// `downloadUrl` points at Comfy-Org's ungated re-host, whose ae.safetensors is
// byte-identical (same SHA-256) to the official file; `sourceUrl` still points
// at the official page for the manual "Get ↗" fallback.
const FLUX1_CLIP_L: CompanionRequirement = {
  kind: 'clip_l',
  fileNames: ['clip_l.safetensors'],
  sourceUrl: 'https://huggingface.co/comfyanonymous/flux_text_encoders',
  licence: LICENCES.apache2,
  sizeLabel: '246 MB',
  downloadUrl: 'https://huggingface.co/comfyanonymous/flux_text_encoders/resolve/main/clip_l.safetensors',
  sha256: '660c6f5b1abae9dc498ac2d21e1347d2abdb0cf6c0c0c8576cd796491d9a6cdd',
  sizeBytes: 246_144_152,
};

// Prefer the fp8 encoder (4.9 GB) over fp16 (9.8 GB) — saner for quantized
// models. fp16 stays an accepted filename so an existing fp16 is still matched.
const FLUX1_T5XXL: CompanionRequirement = {
  kind: 't5xxl',
  fileNames: ['t5xxl_fp8_e4m3fn.safetensors', 't5xxl_fp16.safetensors'],
  sourceUrl: 'https://huggingface.co/comfyanonymous/flux_text_encoders',
  licence: LICENCES.apache2,
  sizeLabel: '4.9 GB (fp8)',
  downloadUrl:
    'https://huggingface.co/comfyanonymous/flux_text_encoders/resolve/main/t5xxl_fp8_e4m3fn.safetensors',
  sha256: '7d330da4816157540d6bb7838bf63a0f02f573fc48ca4d8de34bb0cbfd514f09',
  sizeBytes: 4_893_934_904,
};

const FLUX1_VAE: CompanionRequirement = {
  kind: 'vae',
  fileNames: ['ae.safetensors'],
  sourceUrl: 'https://huggingface.co/black-forest-labs/FLUX.1-schnell',
  licence: LICENCES.apache2,
  sizeLabel: '335 MB',
  downloadUrl:
    'https://huggingface.co/Comfy-Org/Omnigen2_ComfyUI_repackaged/resolve/main/split_files/vae/ae.safetensors',
  sha256: 'afc8e28272cd15db3919bacdb6918ce9c1ed22e96cb12c4d5ed0fba823529e38',
  sizeBytes: 335_304_388,
};

export const FLUX1_COMPANIONS: CompanionRequirement[] = [
  FLUX1_CLIP_L,
  FLUX1_T5XXL,
  FLUX1_VAE,
];

// FLUX.2 uses a Qwen3 LLM text encoder + its own VAE (locations per the
// stable-diffusion.cpp flux2 docs). The VAE ships as `ae.safetensors` in
// black-forest-labs/FLUX.2-dev (ungated) — rename it to flux2_ae.safetensors
// so it can't collide with the FLUX.1 ae.safetensors; Comfy-Org/flux2-klein
// ships the same file as flux2-vae.safetensors.
// The link, the licence, the size and the hash below are those of the
// Comfy-Org copy (Comfy-Org/flux2-klein, now Comfy-Org/Flux-2-Klein-4B, tagged
// Apache-2.0; split_files/vae/flux2-vae.safetensors, Hugging Face API,
// 2026-11-17). FLUX.2-dev's ae.safetensors has the same size; its hash is not
// readable without a login, and that repo is tagged non-commercial.
const FLUX2_VAE: CompanionRequirement = {
  kind: 'vae',
  fileNames: ['flux2_ae.safetensors', 'flux2-vae.safetensors'],
  sourceUrl: 'https://huggingface.co/Comfy-Org/Flux-2-Klein-4B',
  licence: LICENCES.apache2,
  sizeLabel: '336 MB',
  sha256: '868fe7b343cc8f3a19dbcfcafbc3d5f888802be3f89bd81b65b3621a066ce8f3',
  sizeBytes: 336_211_292,
};

/** FLUX.2 Klein 4B variants: Qwen3-4B encoder (GGUF or Comfy-Org safetensors). */
export const FLUX2_4B_COMPANIONS: CompanionRequirement[] = [
  {
    kind: 'llm',
    fileNames: ['Qwen3-4B-Q4_0.gguf', 'qwen_3_4b.safetensors'],
    sourceUrl: 'https://huggingface.co/unsloth/Qwen3-4B-GGUF',
    licence: LICENCES.apache2,
    sizeLabel: '2.4 GB',
  },
  FLUX2_VAE,
];

/** FLUX.2 Klein 9B variant: Qwen3-8B encoder (no Q4_0 published; Q4_K_M is the small quant). */
export const FLUX2_9B_COMPANIONS: CompanionRequirement[] = [
  {
    kind: 'llm',
    fileNames: ['Qwen3-8B-Q4_K_M.gguf', 'qwen_3_8b.safetensors'],
    sourceUrl: 'https://huggingface.co/unsloth/Qwen3-8B-GGUF',
    licence: LICENCES.apache2,
    sizeLabel: '5.0 GB',
  },
  FLUX2_VAE,
];

/** Generic FLUX.2 companion set for custom imports (accepts either Qwen size). */
export const FLUX2_COMPANIONS: CompanionRequirement[] = [
  {
    kind: 'llm',
    fileNames: [
      'Qwen3-4B-Q4_0.gguf',
      'Qwen3-8B-Q4_K_M.gguf',
      'qwen_3_4b.safetensors',
      'qwen_3_8b.safetensors',
    ],
    sourceUrl: 'https://huggingface.co/unsloth/Qwen3-4B-GGUF',
    licence: LICENCES.apache2,
    sizeLabel: '2.4–5.0 GB',
  },
  FLUX2_VAE,
];

/**
 * MOSS-Image (release 1.5.3): a 5B diffusion transformer with the Qwen3.5 9B
 * LLM text encoder, the FLUX.2 VAE (byte-identical to {@link FLUX2_VAE}, same
 * sha256 in Comfy-Org/MOSS-Image) and an external `tokenizer.json`, because
 * Qwen3.5's vocabulary differs from the tokenizer embedded in the GGUF
 * (stable-diffusion.cpp docs/models/moss_image.md at the pinned 532d2c1).
 * The tokenizer is saved as `tokenizer_qwen3.5.json` (upstream's name) so it
 * can't be mistaken for another model's `tokenizer.json`.
 */
// Links, sizes and hashes from the Hugging Face API (?blobs=true, 2026-12-05);
// all three repos are Apache-2.0 and not gated.
const MOSS_LLM: CompanionRequirement = {
  kind: 'llm',
  fileNames: ['Qwen3.5-9B-Q4_K_M.gguf'],
  sourceUrl: 'https://huggingface.co/unsloth/Qwen3.5-9B-GGUF',
  licence: LICENCES.apache2,
  sizeLabel: '5.7 GB',
  downloadUrl: 'https://huggingface.co/unsloth/Qwen3.5-9B-GGUF/resolve/main/Qwen3.5-9B-Q4_K_M.gguf',
  sha256: '03b74727a860a56338e042c4420bb3f04b2fec5734175f4cb9fa853daf52b7e8',
  sizeBytes: 5_680_522_464,
};

/**
 * The FLUX.2 VAE from Comfy-Org/MOSS-Image (same bytes and sha256 as
 * {@link FLUX2_VAE}). It downloads as `flux2-vae.safetensors`, a name FLUX.2
 * Klein also accepts, so one copy serves both families. FLUX2_VAE itself stays
 * link-only (X70); this entry carries the link of the repo it names.
 */
const MOSS_VAE: CompanionRequirement = {
  ...FLUX2_VAE,
  fileNames: ['flux2-vae.safetensors', 'flux2_ae.safetensors'],
  sourceUrl: 'https://huggingface.co/Comfy-Org/MOSS-Image',
  downloadUrl: 'https://huggingface.co/Comfy-Org/MOSS-Image/resolve/main/vae/flux2-vae.safetensors',
};

const MOSS_TOKENIZER: CompanionRequirement = {
  kind: 'tokenizer',
  fileNames: ['tokenizer_qwen3.5.json', 'tokenizer.json'],
  sourceUrl: 'https://huggingface.co/OpenMOSS-Team/MOSS-Image-Base/tree/main/tokenizer',
  licence: LICENCES.apache2,
  sizeLabel: '20 MB',
  downloadUrl: 'https://huggingface.co/OpenMOSS-Team/MOSS-Image-Base/resolve/main/tokenizer/tokenizer.json',
  sha256: '06b9509352d2af50381ab2247e083b80d32d5c0aba91c272ca9ff729b6a0e523',
  sizeBytes: 19_989_325,
};

export const MOSS_COMPANIONS: CompanionRequirement[] = [MOSS_LLM, MOSS_VAE, MOSS_TOKENIZER];

// ─── Family presets ────────────────────────────────────────────────────

export const FAMILY_PRESETS: Record<SdModelFamily, SdModelMeta> = {
  sd15: {
    family: 'sd15',
    defaults: { width: 512, height: 512, steps: 20, cfgScale: 7.0, sampler: 'euler_a' },
    capabilities: { txt2img: true, img2img: true, reference: true },
  },
  sdxl: {
    family: 'sdxl',
    defaults: { width: 1024, height: 1024, steps: 25, cfgScale: 5.0, sampler: 'euler' },
    capabilities: { txt2img: true, img2img: true, reference: false },
  },
  sd3: {
    family: 'sd3',
    defaults: { width: 1024, height: 1024, steps: 28, cfgScale: 4.5, sampler: 'euler' },
    capabilities: { txt2img: true, img2img: true, reference: false },
  },
  flux1: {
    family: 'flux1',
    defaults: { width: 1024, height: 1024, steps: 20, cfgScale: 1.0, sampler: 'euler' },
    capabilities: { txt2img: true, img2img: false, reference: false },
    useDiffusionModelFlag: true,
    companions: FLUX1_COMPANIONS,
  },
  flux2: {
    family: 'flux2',
    defaults: { width: 1024, height: 1024, steps: 4, cfgScale: 1.0, sampler: 'euler' },
    capabilities: { txt2img: true, img2img: true, reference: false },
    useDiffusionModelFlag: true,
    companions: FLUX2_COMPANIONS,
  },
  // Text-to-image only (D1): editing needs an engine newer than the pin.
  moss: {
    family: 'moss',
    defaults: { width: 1024, height: 1024, steps: 50, cfgScale: 3.0, sampler: 'euler' },
    capabilities: { txt2img: true, img2img: false, reference: false },
    useDiffusionModelFlag: true,
    companions: MOSS_COMPANIONS,
  },
};

/** The families a user may pick for a custom import (all of them). */
export const SD_FAMILIES: SdModelFamily[] = ['sd15', 'sdxl', 'sd3', 'flux1', 'flux2', 'moss'];

// ─── Per-family generation parameter schema (W2c) ──────────────────────

/** sd-cli `--sampling-method` values (stable-diffusion.cpp, 2026-09). */
export const SD_SAMPLERS: readonly string[] = [
  'euler',
  'euler_a',
  'heun',
  'dpm2',
  'dpm++2s_a',
  'dpm++2m',
  'dpm++2mv2',
  'ipndm',
  'ipndm_v',
  'lcm',
  'ddim_trailing',
  'tcd',
];

/** sd-cli `--scheduler` values. */
export const SD_SCHEDULERS: readonly string[] = ['discrete', 'karras', 'exponential', 'ays', 'gits'];

const SD_FIELDS: readonly ImageParamField[] = [
  { key: 'width', label: 'Width', kind: 'number', min: 64, max: 2048, step: 64 },
  { key: 'height', label: 'Height', kind: 'number', min: 64, max: 2048, step: 64 },
  { key: 'steps', label: 'Steps', kind: 'number', min: 1, max: 150, step: 1 },
  { key: 'cfgScale', label: 'CFG scale', kind: 'number', min: 0, max: 30, step: 0.5 },
  { key: 'sampler', label: 'Sampler', kind: 'select', options: SD_SAMPLERS },
  { key: 'scheduler', label: 'Scheduler', kind: 'select', options: SD_SCHEDULERS },
  { key: 'negativePrompt', label: 'Negative prompt', kind: 'text' },
  { key: 'seed', label: 'Seed', kind: 'number', min: 0, step: 1, hint: 'Fixed seed; empty = random per image.' },
];

const SD_SCHEMA: ImageParamSchema = { fields: SD_FIELDS, sizeMode: 'image_size', maxReferences: 0 };

/**
 * What the per-model params dialog renders for a local model — the same
 * sd-cli surface for every family (FLUX ignores CFG > 1 and negative prompts
 * but accepts the flags). Placeholders come from the model's own `defaults`.
 */
export const FAMILY_PARAM_SCHEMAS: Record<SdModelFamily, ImageParamSchema> = {
  sd15: SD_SCHEMA,
  sdxl: SD_SCHEMA,
  sd3: SD_SCHEMA,
  flux1: {
    ...SD_SCHEMA,
    fields: SD_FIELDS.map((f) =>
      f.key === 'cfgScale' ? { ...f, hint: 'FLUX runs guidance-distilled; keep 1.0.' } : f,
    ),
  },
  flux2: {
    ...SD_SCHEMA,
    fields: SD_FIELDS.map((f) =>
      f.key === 'cfgScale' ? { ...f, hint: 'FLUX runs guidance-distilled; keep 1.0.' } : f,
    ),
  },
  moss: {
    ...SD_SCHEMA,
    fields: SD_FIELDS.map((f) =>
      f.key === 'cfgScale' ? { ...f, hint: 'MOSS-Image is tuned for 3.0.' } : f,
    ),
  },
};

// ─── Per-family hardware floors (VRAM/RAM preflight) ───────────────────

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
  // (T04, docs/release-1.6/moss-image-measurements.md): the 6 GB laptop runs it
  // (text encoder on the CPU, ~3.0 GiB GPU); with the encoder on the CPU or the
  // weights offloaded, sd-cli itself holds 5.5-9.7 GB of RAM, so 16 GB. From a
  // 12 GB card the plan keeps the encoder on the GPU (1.08 GB of RAM on the
  // T4), so the RAM floor is waived there (T77).
  moss: { minVramGB: 6, minRamGB: 16, countEncoders: true, hardFloorLabel: 'MOSS-Image', ramFloorWaivedAtVramGB: 12 },
};
