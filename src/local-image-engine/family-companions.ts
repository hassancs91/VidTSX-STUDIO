import { LICENCES } from '@shared/model-library/licences';
import type { CompanionRequirement } from './types';

/**
 * Companion file definitions (text encoders, VAEs, tokenizers) per family:
 * the files a model needs beside its main weights, with their download links,
 * hashes and sizes. Family presets and catalogue entries point at these lists.
 */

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
