import type { LicensedProfile } from '@shared/model-library/types';
import { LICENCES, civitaiCreatorTerms } from '@shared/model-library/licences';
import type { ModelProfileEnvelope } from '@shared/model-library/types';
import type { SdModelMeta } from './types';
import {
  FLUX1_COMPANIONS,
  FLUX2_4B_COMPANIONS,
  FLUX2_9B_COMPANIONS,
  MOSS_COMPANIONS,
} from './family-companions';

/**
 * Curated catalog of SD/Flux model profiles (design §3.1). A profile is
 * metadata + links, NOT a download instruction — there is no owner
 * infrastructure. `downloadUrl` is present only for stable, public,
 * unauthenticated hosts (D1 hybrid); everything else is link-only via
 * `sourceUrl` and dropped into the models folder by the user. New models and
 * link fixes ship via app updates (this catalog is compiled in).
 *
 * `matchFileNames` (old `modelFileName`) auto-matches canonically-named files in
 * the models folder to a profile, preserving the profile's tuned defaults and,
 * critically, its family (which drives sd-cli flags + companion requirements).
 */
export type SdModelProfile = ModelProfileEnvelope<SdModelMeta>;

export const SD_MODEL_CATALOG: LicensedProfile<SdModelMeta>[] = [
  // ═══════════════════════════════════════════════════════════════════
  // Tiny / Test models
  // ═══════════════════════════════════════════════════════════════════

  {
    id: 'bk-sdm-tiny-q4_0',
    licence: LICENCES.openrailM,
    // Not recommended (RCS-1, 1.5 test run): every picture comes out red-brown —
    // the cast is in the 4-bit weights (a full-precision VAE does not remove it) —
    // and Content Safety then blocks harmless fruit. SD 1.5 Base Q8 is the starter.
    category: 'image',
    name: 'BK-SDM-Tiny Q4 (fastest)',
    sizeBytes: 686_000_000,
    sizeLabel: '654 MB',
    matchFileNames: ['model_q4_0.gguf'],
    sourceUrl: 'https://huggingface.co/Sashkanik13/bk-sdm-tiny-text2img-gguf',
    downloadUrl: 'https://huggingface.co/Sashkanik13/bk-sdm-tiny-text2img-gguf/resolve/main/model_q4_0.gguf',
    sha256: '63c37ad4560a340467ecfdca5bf3d04026932ac75c2eaa7969802cc6b3c4f5be',
    meta: {
      family: 'sd15',
      // Not an LCM model: 4 LCM steps gave a flat noise field (RL-1, 1.5 test run).
      // A small distilled SD 1.5, sampled like one.
      defaults: { width: 512, height: 512, steps: 20, cfgScale: 7.0, sampler: 'euler_a' },
      capabilities: { txt2img: true, img2img: false, reference: false },
    },
  },

  // ═══════════════════════════════════════════════════════════════════
  // SD 1.5 models
  // ═══════════════════════════════════════════════════════════════════

  {
    id: 'sd15-base-q4',
    licence: LICENCES.openrailM,
    category: 'image',
    name: 'SD 1.5 Base Q4 (GGUF)',
    sizeBytes: 1_747_190_784,
    sizeLabel: '1.7 GB',
    matchFileNames: ['stable-diffusion-v1-5-Q4_0.gguf'],
    sourceUrl: 'https://huggingface.co/gpustack/stable-diffusion-v1-5-GGUF',
    downloadUrl: 'https://huggingface.co/gpustack/stable-diffusion-v1-5-GGUF/resolve/main/stable-diffusion-v1-5-Q4_0.gguf',
    sha256: 'c2f6e92f9d08d69cc673a1003528ac8199274b3c0eaec88d5fbefe5af67bd42b',
    meta: {
      family: 'sd15',
      defaults: { width: 512, height: 512, steps: 20, cfgScale: 7.0, sampler: 'euler_a' },
      capabilities: { txt2img: true, img2img: true, reference: true },
    },
  },

  {
    id: 'sd15-base-q8',
    licence: LICENCES.openrailM,
    recommended: true,
    category: 'image',
    name: 'SD 1.5 Base Q8 (GGUF)',
    sizeBytes: 1_881_241_504,
    sizeLabel: '1.9 GB',
    matchFileNames: ['stable-diffusion-v1-5-Q8_0.gguf'],
    sourceUrl: 'https://huggingface.co/gpustack/stable-diffusion-v1-5-GGUF',
    downloadUrl: 'https://huggingface.co/gpustack/stable-diffusion-v1-5-GGUF/resolve/main/stable-diffusion-v1-5-Q8_0.gguf',
    sha256: 'a51037fac577d133fe3b83a4a0c2a7605615786f07bdec397378143fe0361f32',
    meta: {
      family: 'sd15',
      defaults: { width: 512, height: 512, steps: 20, cfgScale: 7.0, sampler: 'euler_a' },
      capabilities: { txt2img: true, img2img: true, reference: true },
    },
  },

  {
    id: 'sd15-dreamshaper-8',
    licence: civitaiCreatorTerms(4384, 'dreamshaper'),
    category: 'image',
    name: 'DreamShaper 8 (SD 1.5)',
    sizeBytes: 2_130_000_000,
    sizeLabel: '2.1 GB',
    matchFileNames: ['dreamshaper-8.safetensors', 'DreamShaper_8_pruned.safetensors'],
    sourceUrl: 'https://civitai.com/models/4384/dreamshaper',
    meta: {
      family: 'sd15',
      defaults: { width: 512, height: 512, steps: 20, cfgScale: 7.0, sampler: 'euler_a' },
      capabilities: { txt2img: true, img2img: true, reference: false },
    },
  },

  {
    id: 'sd15-realistic-vision-v6',
    licence: LICENCES.openrailM,
    category: 'image',
    name: 'Realistic Vision V6.0 (SD 1.5)',
    sizeBytes: 2_130_000_000,
    sizeLabel: '2.1 GB',
    matchFileNames: ['Realistic_Vision_V6.0_NV_B1_fp16.safetensors'],
    sourceUrl: 'https://huggingface.co/SG161222/Realistic_Vision_V6.0_B1_noVAE',
    downloadUrl: 'https://huggingface.co/SG161222/Realistic_Vision_V6.0_B1_noVAE/resolve/main/Realistic_Vision_V6.0_NV_B1_fp16.safetensors',
    sha256: 'c48bfd159cd7a6507b128685e963c398fa72399cefafaf603781df50ce836cc7',
    meta: {
      family: 'sd15',
      defaults: { width: 512, height: 512, steps: 25, cfgScale: 7.0, sampler: 'euler_a' },
      capabilities: { txt2img: true, img2img: true, reference: true },
    },
  },

  {
    id: 'sd15-deliberate-v3',
    licence: LICENCES.ccByNcNd4,
    category: 'image',
    name: 'Deliberate V3 (SD 1.5)',
    sizeBytes: 2_130_000_000,
    sizeLabel: '2.1 GB',
    matchFileNames: ['deliberate-v3.safetensors', 'Deliberate_v3.safetensors'],
    sourceUrl: 'https://huggingface.co/XpucT/Deliberate',
    meta: {
      family: 'sd15',
      defaults: { width: 512, height: 512, steps: 20, cfgScale: 7.0, sampler: 'euler_a' },
      capabilities: { txt2img: true, img2img: true, reference: true },
    },
  },

  {
    id: 'sd15-anything-v5',
    licence: civitaiCreatorTerms(9409, 'anything-v5ink'),
    category: 'image',
    name: 'Anything V5 (SD 1.5, Anime)',
    sizeBytes: 2_130_000_000,
    sizeLabel: '2.1 GB',
    matchFileNames: ['anything-v5.safetensors', 'AnythingV5_v5PrtRE.safetensors'],
    sourceUrl: 'https://civitai.com/models/9409/anything-v5ink',
    meta: {
      family: 'sd15',
      defaults: { width: 512, height: 512, steps: 20, cfgScale: 7.0, sampler: 'euler_a' },
      capabilities: { txt2img: true, img2img: true, reference: true },
    },
  },

  {
    id: 'sd15-epicrealism',
    licence: civitaiCreatorTerms(25694, 'epicrealism'),
    category: 'image',
    name: 'epiCRealism Natural Sin (SD 1.5)',
    sizeBytes: 2_130_000_000,
    sizeLabel: '2.1 GB',
    matchFileNames: ['epicrealism.safetensors', 'epicrealism_naturalSinRC1VAE.safetensors'],
    sourceUrl: 'https://civitai.com/models/25694/epicrealism',
    meta: {
      family: 'sd15',
      defaults: { width: 512, height: 512, steps: 25, cfgScale: 7.0, sampler: 'euler_a' },
      capabilities: { txt2img: true, img2img: true, reference: true },
    },
  },

  // ═══════════════════════════════════════════════════════════════════
  // SDXL models
  // ═══════════════════════════════════════════════════════════════════

  {
    id: 'sdxl-base-q4',
    licence: LICENCES.openrailPlusPlus,
    category: 'image',
    name: 'SDXL Base 1.0 Q4 (GGUF)',
    sizeBytes: 3_940_010_720,
    sizeLabel: '3.9 GB',
    matchFileNames: ['stable-diffusion-xl-base-1.0-Q4_0.gguf'],
    sourceUrl: 'https://huggingface.co/gpustack/stable-diffusion-xl-base-1.0-GGUF',
    downloadUrl: 'https://huggingface.co/gpustack/stable-diffusion-xl-base-1.0-GGUF/resolve/main/stable-diffusion-xl-base-1.0-Q4_0.gguf',
    sha256: '4ab9818c9b3428eca96834c51fe294885608480991463f55bd9be53c822567c3',
    meta: {
      family: 'sdxl',
      defaults: { width: 1024, height: 1024, steps: 25, cfgScale: 5.0, sampler: 'euler' },
      capabilities: { txt2img: true, img2img: true, reference: false },
    },
  },

  {
    id: 'sdxl-turbo-q8',
    licence: LICENCES.sdxlTurbo,
    category: 'image',
    name: 'SDXL Turbo Q8 (GGUF, 1-step)',
    sizeBytes: 5_040_957_760,
    sizeLabel: '5.0 GB',
    matchFileNames: ['stable-diffusion-xl-1.0-turbo-Q8_0.gguf'],
    sourceUrl: 'https://huggingface.co/gpustack/stable-diffusion-xl-1.0-turbo-GGUF',
    downloadUrl: 'https://huggingface.co/gpustack/stable-diffusion-xl-1.0-turbo-GGUF/resolve/main/stable-diffusion-xl-1.0-turbo-Q8_0.gguf',
    sha256: '32b5ede87470ff486a5abcff3954cc2650292a2601af1c17724108e0abb5905d',
    meta: {
      family: 'sdxl',
      defaults: { width: 512, height: 512, steps: 1, cfgScale: 1.0, sampler: 'euler' },
      capabilities: { txt2img: true, img2img: true, reference: false },
    },
  },

  {
    id: 'sdxl-lightning',
    licence: LICENCES.openrailPlusPlus,
    recommended: true,
    category: 'image',
    name: 'SDXL Lightning Q8 (GGUF, 4-step)',
    sizeBytes: 4_098_988_672,
    sizeLabel: '4.1 GB',
    matchFileNames: ['sdxl_lightning_4step.q8_0.gguf'],
    sourceUrl: 'https://huggingface.co/OlegSkutte/SDXL-Lightning-GGUF',
    downloadUrl: 'https://huggingface.co/OlegSkutte/SDXL-Lightning-GGUF/resolve/main/sdxl_lightning_4step.q8_0.gguf',
    sha256: '3a8b2ea93d0b0c5e72c82ed518aea715203173e2afbf8b7e47335d7f8799ef78',
    meta: {
      family: 'sdxl',
      defaults: { width: 1024, height: 1024, steps: 4, cfgScale: 1.0, sampler: 'lcm' },
      capabilities: { txt2img: true, img2img: true, reference: false },
    },
  },

  {
    id: 'sdxl-juggernaut-xl',
    licence: civitaiCreatorTerms(133005, 'juggernaut-xl'),
    category: 'image',
    name: 'Juggernaut XL (SDXL)',
    sizeBytes: 6_940_000_000,
    sizeLabel: '6.9 GB',
    matchFileNames: ['juggernaut-xl.safetensors', 'juggernautXL_juggXILByRundiffusion.safetensors'],
    sourceUrl: 'https://civitai.com/models/133005/juggernaut-xl',
    meta: {
      family: 'sdxl',
      defaults: { width: 1024, height: 1024, steps: 25, cfgScale: 5.0, sampler: 'dpmpp_2m' },
      capabilities: { txt2img: true, img2img: true, reference: false },
    },
  },

  {
    id: 'sdxl-realvisxl-v5',
    licence: LICENCES.openrailPlusPlus,
    category: 'image',
    name: 'RealVisXL V5.0 (SDXL)',
    sizeBytes: 6_800_000_000,
    sizeLabel: '6.5 GB',
    matchFileNames: ['realvisxl-v5.safetensors', 'RealVisXL_V5.0_fp16.safetensors'],
    sourceUrl: 'https://huggingface.co/SG161222/RealVisXL_V5.0',
    meta: {
      family: 'sdxl',
      defaults: { width: 1024, height: 1024, steps: 25, cfgScale: 5.0, sampler: 'dpmpp_2m' },
      capabilities: { txt2img: true, img2img: true, reference: false },
    },
  },

  {
    id: 'sdxl-dreamshaper-xl',
    licence: civitaiCreatorTerms(112902, 'dreamshaper-xl'),
    category: 'image',
    name: 'DreamShaper XL (SDXL)',
    sizeBytes: 6_500_000_000,
    sizeLabel: '6.2 GB',
    matchFileNames: ['dreamshaper-xl.safetensors', 'DreamShaperXL_Turbo_v2_1.safetensors'],
    sourceUrl: 'https://civitai.com/models/112902/dreamshaper-xl',
    meta: {
      family: 'sdxl',
      defaults: { width: 1024, height: 1024, steps: 25, cfgScale: 5.0, sampler: 'dpmpp_2m' },
      capabilities: { txt2img: true, img2img: true, reference: false },
    },
  },

  {
    id: 'sdxl-epicrealism-xl',
    licence: civitaiCreatorTerms(277058, 'epicrealism-xl'),
    category: 'image',
    name: 'epiCRealism XL (SDXL)',
    sizeBytes: 6_500_000_000,
    sizeLabel: '6.2 GB',
    matchFileNames: ['epicrealism-xl.safetensors', 'epicrealismXL_vxviLastfameRealism.safetensors'],
    sourceUrl: 'https://civitai.com/models/277058/epicrealism-xl',
    meta: {
      family: 'sdxl',
      defaults: { width: 1024, height: 1024, steps: 25, cfgScale: 5.0, sampler: 'dpmpp_2m' },
      capabilities: { txt2img: true, img2img: true, reference: false },
    },
  },

  // ═══════════════════════════════════════════════════════════════════
  // SD 3.5 models
  // ═══════════════════════════════════════════════════════════════════

  {
    id: 'sd35-medium-q4',
    licence: LICENCES.stabilityCommunity,
    category: 'image',
    name: 'SD 3.5 Medium Q4 (GGUF)',
    sizeBytes: 8_915_187_392,
    sizeLabel: '8.9 GB',
    matchFileNames: ['stable-diffusion-v3-5-medium-Q4_0.gguf'],
    sourceUrl: 'https://huggingface.co/gpustack/stable-diffusion-v3-5-medium-GGUF',
    downloadUrl: 'https://huggingface.co/gpustack/stable-diffusion-v3-5-medium-GGUF/resolve/main/stable-diffusion-v3-5-medium-Q4_0.gguf',
    sha256: '455a86af144d3726d054b9f1d980274dacebdcd722227571c6d34a5555494f21',
    meta: {
      family: 'sd3',
      defaults: { width: 1024, height: 1024, steps: 28, cfgScale: 4.5, sampler: 'euler' },
      capabilities: { txt2img: true, img2img: true, reference: false },
    },
  },

  {
    id: 'sd35-medium-q8',
    licence: LICENCES.stabilityCommunity,
    category: 'image',
    name: 'SD 3.5 Medium Q8 (GGUF)',
    sizeBytes: 10_026_419_712,
    sizeLabel: '10.0 GB',
    matchFileNames: ['stable-diffusion-v3-5-medium-Q8_0.gguf'],
    sourceUrl: 'https://huggingface.co/gpustack/stable-diffusion-v3-5-medium-GGUF',
    downloadUrl: 'https://huggingface.co/gpustack/stable-diffusion-v3-5-medium-GGUF/resolve/main/stable-diffusion-v3-5-medium-Q8_0.gguf',
    sha256: 'df88100deef8af5f77cb0f35da785cebca9b82850ceabbec2a7057a7a116b33c',
    meta: {
      family: 'sd3',
      defaults: { width: 1024, height: 1024, steps: 28, cfgScale: 4.5, sampler: 'euler' },
      capabilities: { txt2img: true, img2img: true, reference: false },
    },
  },

  {
    id: 'sd35-large-q4',
    licence: LICENCES.stabilityCommunity,
    category: 'image',
    name: 'SD 3.5 Large Q4 (GGUF)',
    sizeBytes: 11_942_648_448,
    sizeLabel: '11.9 GB',
    matchFileNames: ['stable-diffusion-v3-5-large-Q4_0.gguf'],
    sourceUrl: 'https://huggingface.co/gpustack/stable-diffusion-v3-5-large-GGUF',
    downloadUrl: 'https://huggingface.co/gpustack/stable-diffusion-v3-5-large-GGUF/resolve/main/stable-diffusion-v3-5-large-Q4_0.gguf',
    sha256: 'b1fcabab3af5dbb828c020281e93090bfb0aad29a4b065eb0d847988a94190f0',
    meta: {
      family: 'sd3',
      defaults: { width: 1024, height: 1024, steps: 28, cfgScale: 4.5, sampler: 'euler' },
      capabilities: { txt2img: true, img2img: true, reference: false },
    },
  },

  {
    id: 'sd35-large-q8',
    licence: LICENCES.stabilityCommunity,
    category: 'image',
    name: 'SD 3.5 Large Q8 (GGUF)',
    sizeBytes: 15_949_811_072,
    sizeLabel: '15.9 GB',
    matchFileNames: ['stable-diffusion-v3-5-large-Q8_0.gguf'],
    sourceUrl: 'https://huggingface.co/gpustack/stable-diffusion-v3-5-large-GGUF',
    downloadUrl: 'https://huggingface.co/gpustack/stable-diffusion-v3-5-large-GGUF/resolve/main/stable-diffusion-v3-5-large-Q8_0.gguf',
    sha256: '69f4297a8c8e48187486c603ac47f6919dddd49bc0a869553afd4784982406fe',
    meta: {
      family: 'sd3',
      defaults: { width: 1024, height: 1024, steps: 28, cfgScale: 4.5, sampler: 'euler' },
      capabilities: { txt2img: true, img2img: true, reference: false },
    },
  },

  {
    id: 'sd35-large-turbo-q4',
    licence: LICENCES.stabilityCommunity,
    recommended: true,
    category: 'image',
    name: 'SD 3.5 Large Turbo Q4 (GGUF, 4-step)',
    sizeBytes: 11_942_648_448,
    sizeLabel: '11.9 GB',
    matchFileNames: ['stable-diffusion-v3-5-large-turbo-Q4_0.gguf'],
    sourceUrl: 'https://huggingface.co/gpustack/stable-diffusion-v3-5-large-turbo-GGUF',
    downloadUrl: 'https://huggingface.co/gpustack/stable-diffusion-v3-5-large-turbo-GGUF/resolve/main/stable-diffusion-v3-5-large-turbo-Q4_0.gguf',
    sha256: '118d16dd3907d19fe3f59645778148c1e0b7a11409e55eb84c69028283b9b02c',
    meta: {
      family: 'sd3',
      defaults: { width: 1024, height: 1024, steps: 4, cfgScale: 0, sampler: 'euler' },
      capabilities: { txt2img: true, img2img: true, reference: false },
    },
  },

  // ═══════════════════════════════════════════════════════════════════
  // FLUX.2 Klein (needs --diffusion-model + --llm Qwen encoder + VAE)
  // ═══════════════════════════════════════════════════════════════════

  {
    id: 'flux2-klein-4b-q4',
    licence: LICENCES.apache2,
    recommended: true,
    category: 'image',
    name: 'Flux.2 Klein 4B Q4 (GGUF, 4-step)',
    sizeBytes: 2_460_378_560,
    sizeLabel: '2.5 GB',
    matchFileNames: ['flux-2-klein-4b-Q4_0.gguf'],
    sourceUrl: 'https://huggingface.co/leejet/FLUX.2-klein-4B-GGUF',
    downloadUrl: 'https://huggingface.co/leejet/FLUX.2-klein-4B-GGUF/resolve/main/flux-2-klein-4b-Q4_0.gguf',
    sha256: 'd1023499ef3f2f82ff7c50e6778495195c1b6cc34835741778868428111f9ff4',
    meta: {
      family: 'flux2',
      defaults: { width: 1024, height: 1024, steps: 4, cfgScale: 1.0, sampler: 'euler' },
      capabilities: { txt2img: true, img2img: true, reference: false },
      useDiffusionModelFlag: true,
      companions: FLUX2_4B_COMPANIONS,
    },
  },

  {
    id: 'flux2-klein-4b-q8',
    licence: LICENCES.apache2,
    category: 'image',
    name: 'Flux.2 Klein 4B Q8 (GGUF, 4-step)',
    sizeBytes: 4_300_629_440,
    sizeLabel: '4.3 GB',
    matchFileNames: ['flux-2-klein-4b-Q8_0.gguf'],
    sourceUrl: 'https://huggingface.co/leejet/FLUX.2-klein-4B-GGUF',
    downloadUrl: 'https://huggingface.co/leejet/FLUX.2-klein-4B-GGUF/resolve/main/flux-2-klein-4b-Q8_0.gguf',
    sha256: '0bba6951258ec8f92d51114a8fa13e66828297bfff58a738f52729b3ef66fa28',
    meta: {
      family: 'flux2',
      defaults: { width: 1024, height: 1024, steps: 4, cfgScale: 1.0, sampler: 'euler' },
      capabilities: { txt2img: true, img2img: true, reference: false },
      useDiffusionModelFlag: true,
      companions: FLUX2_4B_COMPANIONS,
    },
  },

  {
    id: 'flux2-klein-9b-q4',
    licence: LICENCES.fluxNonCommercial,
    category: 'image',
    name: 'Flux.2 Klein 9B Q4 (GGUF, 4-step)',
    sizeBytes: 5_616_208_032,
    sizeLabel: '5.6 GB',
    matchFileNames: ['flux-2-klein-9b-Q4_0.gguf'],
    sourceUrl: 'https://huggingface.co/leejet/FLUX.2-klein-9B-GGUF',
    downloadUrl: 'https://huggingface.co/leejet/FLUX.2-klein-9B-GGUF/resolve/main/flux-2-klein-9b-Q4_0.gguf',
    sha256: 'a7e77afa96871d16679ff7b949bd25f20c8179f219c4b662cac91e81ed99b944',
    meta: {
      family: 'flux2',
      defaults: { width: 1024, height: 1024, steps: 4, cfgScale: 1.0, sampler: 'euler' },
      capabilities: { txt2img: true, img2img: true, reference: false },
      useDiffusionModelFlag: true,
      companions: FLUX2_9B_COMPANIONS,
    },
  },

  // ═══════════════════════════════════════════════════════════════════
  // MOSS-Image SFT (release 1.5.3): --diffusion-model + --llm Qwen3.5 9B +
  // FLUX.2 VAE + --tokenizer. Sizes and hashes: Hugging Face API, 2026-12-05.
  // Q4 is the default size. Not "recommended" (T04: ~5-6 min per image).
  // ═══════════════════════════════════════════════════════════════════

  {
    id: 'moss-image-sft-q4',
    licence: LICENCES.apache2,
    category: 'image',
    name: 'MOSS-Image SFT Q4 (GGUF)',
    sizeBytes: 3_327_400_800,
    sizeLabel: '3.3 GB',
    matchFileNames: ['MOSS-Image-SFT-Q4_0.gguf'],
    sourceUrl: 'https://huggingface.co/leejet/MOSS-Image-SFT-GGUF',
    downloadUrl: 'https://huggingface.co/leejet/MOSS-Image-SFT-GGUF/resolve/main/MOSS-Image-SFT-Q4_0.gguf',
    sha256: 'b59d2461fa431d670471f74ab54fd90a0bfb36799fd3ffbec1cf103568a883b8',
    // Measured (T04, internal/release-1.6/moss-image-measurements.md), default settings.
    // Only the T4 time is shown: the laptop run had no memory record and predates
    // the 6 GB plan, so the card says 6 GB cards are slower instead (T80, Hasan).
    hint: '~5.5 min per 1024² image on a 16 GB T4; 6 GB cards are slower',
    verifiedOn: '2026-12-05',
    meta: {
      family: 'moss',
      defaults: { width: 1024, height: 1024, steps: 50, cfgScale: 3.0, sampler: 'euler' },
      capabilities: { txt2img: true, img2img: false, reference: false },
      useDiffusionModelFlag: true,
      companions: MOSS_COMPANIONS,
    },
  },

  {
    id: 'moss-image-sft-q8',
    licence: LICENCES.apache2,
    category: 'image',
    name: 'MOSS-Image SFT Q8 (GGUF)',
    sizeBytes: 5_705_571_168,
    sizeLabel: '5.7 GB',
    matchFileNames: ['MOSS-Image-SFT-Q8_0.gguf'],
    sourceUrl: 'https://huggingface.co/leejet/MOSS-Image-SFT-GGUF',
    downloadUrl: 'https://huggingface.co/leejet/MOSS-Image-SFT-GGUF/resolve/main/MOSS-Image-SFT-Q8_0.gguf',
    sha256: '740040af6492ae5f951d5b7a8cb56927c1a02e64696f4bd4bd124bb798ce5635',
    meta: {
      family: 'moss',
      defaults: { width: 1024, height: 1024, steps: 50, cfgScale: 3.0, sampler: 'euler' },
      capabilities: { txt2img: true, img2img: false, reference: false },
      useDiffusionModelFlag: true,
      companions: MOSS_COMPANIONS,
    },
  },

  // ═══════════════════════════════════════════════════════════════════
  // FLUX.1 — diffusion-model-only GGUFs (need clip_l + t5xxl + ae.safetensors)
  // ═══════════════════════════════════════════════════════════════════

  {
    id: 'flux-schnell-q2k',
    licence: LICENCES.apache2,
    category: 'image',
    name: 'Flux.1 Schnell Q2_K (GGUF, 4-step)',
    sizeBytes: 4_110_959_520,
    sizeLabel: '4.1 GB',
    matchFileNames: ['flux1-schnell-q2_k.gguf'],
    sourceUrl: 'https://huggingface.co/leejet/FLUX.1-schnell-gguf',
    downloadUrl: 'https://huggingface.co/leejet/FLUX.1-schnell-gguf/resolve/main/flux1-schnell-q2_k.gguf',
    sha256: 'e23c3c58b5475937419dd34ec0ccac301d8348ceadd7838eb367e6ce9329c836',
    meta: {
      family: 'flux1',
      defaults: { width: 1024, height: 1024, steps: 4, cfgScale: 1.0, sampler: 'euler' },
      capabilities: { txt2img: true, img2img: false, reference: false },
      useDiffusionModelFlag: true,
      companions: FLUX1_COMPANIONS,
    },
  },

  {
    id: 'flux-dev-q2k',
    licence: LICENCES.flux1DevNonCommercial,
    category: 'image',
    name: 'Flux.1 Dev Q2_K (GGUF)',
    sizeBytes: 4_151_878_816,
    sizeLabel: '4.2 GB',
    matchFileNames: ['flux1-dev-q2_k.gguf'],
    sourceUrl: 'https://huggingface.co/leejet/FLUX.1-dev-gguf',
    downloadUrl: 'https://huggingface.co/leejet/FLUX.1-dev-gguf/resolve/main/flux1-dev-q2_k.gguf',
    sha256: '616422ef06d522b7f324e72cbd8f9f2058ea0449cae4fbac04a6357542f1eef0',
    meta: {
      family: 'flux1',
      defaults: { width: 1024, height: 1024, steps: 20, cfgScale: 1.0, sampler: 'euler' },
      capabilities: { txt2img: true, img2img: true, reference: false },
      useDiffusionModelFlag: true,
      companions: FLUX1_COMPANIONS,
    },
  },

  {
    id: 'flux-schnell-q3k',
    licence: LICENCES.apache2,
    category: 'image',
    name: 'Flux.1 Schnell Q3_K (GGUF, 4-step)',
    sizeBytes: 5_312_873_376,
    sizeLabel: '5.3 GB',
    matchFileNames: ['flux1-schnell-q3_k.gguf'],
    sourceUrl: 'https://huggingface.co/leejet/FLUX.1-schnell-gguf',
    downloadUrl: 'https://huggingface.co/leejet/FLUX.1-schnell-gguf/resolve/main/flux1-schnell-q3_k.gguf',
    sha256: '2d30aa9b115ad70ddca447cffd4bfd23ec2f50cf4d56e75cef2f6cd65f80816d',
    meta: {
      family: 'flux1',
      defaults: { width: 1024, height: 1024, steps: 4, cfgScale: 1.0, sampler: 'euler' },
      capabilities: { txt2img: true, img2img: false, reference: false },
      useDiffusionModelFlag: true,
      companions: FLUX1_COMPANIONS,
    },
  },

  {
    id: 'flux-dev-q3k',
    licence: LICENCES.flux1DevNonCommercial,
    category: 'image',
    name: 'Flux.1 Dev Q3_K (GGUF)',
    sizeBytes: 5_353_792_672,
    sizeLabel: '5.4 GB',
    matchFileNames: ['flux1-dev-q3_k.gguf'],
    sourceUrl: 'https://huggingface.co/leejet/FLUX.1-dev-gguf',
    downloadUrl: 'https://huggingface.co/leejet/FLUX.1-dev-gguf/resolve/main/flux1-dev-q3_k.gguf',
    sha256: '5c49d16134e8b69b73abe88e70d5ba8aabf2f01e5aa8c725e8941d60249a8d45',
    meta: {
      family: 'flux1',
      defaults: { width: 1024, height: 1024, steps: 20, cfgScale: 1.0, sampler: 'euler' },
      capabilities: { txt2img: true, img2img: true, reference: false },
      useDiffusionModelFlag: true,
      companions: FLUX1_COMPANIONS,
    },
  },

  {
    id: 'flux-mini-q4',
    licence: LICENCES.fluxMiniNonCommercial,
    category: 'image',
    name: 'Flux.1 Mini Q4 (GGUF, 3.2B)',
    sizeBytes: 5_345_764_000,
    sizeLabel: '5.3 GB',
    matchFileNames: ['FLUX.1-mini-Q4_0.gguf'],
    sourceUrl: 'https://huggingface.co/gpustack/FLUX.1-mini-GGUF',
    downloadUrl: 'https://huggingface.co/gpustack/FLUX.1-mini-GGUF/resolve/main/FLUX.1-mini-Q4_0.gguf',
    sha256: 'd96f5d9b5ec4c67796ab67b5576ecf28c0703a8d8fa70d303be4a322a9b76737',
    meta: {
      family: 'flux1',
      defaults: { width: 1024, height: 1024, steps: 20, cfgScale: 1.0, sampler: 'euler' },
      capabilities: { txt2img: true, img2img: false, reference: false },
      useDiffusionModelFlag: true,
      companions: FLUX1_COMPANIONS,
    },
  },

  {
    id: 'flux-schnell-q4',
    licence: LICENCES.apache2,
    recommended: true,
    category: 'image',
    name: 'Flux.1 Schnell Q4 (GGUF, 4-step)',
    sizeBytes: 6_884_606_880,
    sizeLabel: '6.9 GB',
    matchFileNames: ['flux1-schnell-q4_0.gguf'],
    sourceUrl: 'https://huggingface.co/leejet/FLUX.1-schnell-gguf',
    downloadUrl: 'https://huggingface.co/leejet/FLUX.1-schnell-gguf/resolve/main/flux1-schnell-q4_0.gguf',
    sha256: '4f30741d2bfc786c92934ce925fcb0a43df3441e76504b797c3d5d5f0878fa6f',
    meta: {
      family: 'flux1',
      defaults: { width: 1024, height: 1024, steps: 4, cfgScale: 1.0, sampler: 'euler' },
      capabilities: { txt2img: true, img2img: false, reference: false },
      useDiffusionModelFlag: true,
      companions: FLUX1_COMPANIONS,
    },
  },

  {
    id: 'flux-schnell-q8',
    licence: LICENCES.apache2,
    category: 'image',
    name: 'Flux.1 Schnell Q8 (GGUF, 4-step)',
    sizeBytes: 12_801_721_248,
    sizeLabel: '12.8 GB',
    matchFileNames: ['flux1-schnell-q8_0.gguf'],
    sourceUrl: 'https://huggingface.co/leejet/FLUX.1-schnell-gguf',
    downloadUrl: 'https://huggingface.co/leejet/FLUX.1-schnell-gguf/resolve/main/flux1-schnell-q8_0.gguf',
    sha256: '098c424cfa97526d9227da984563ad1509298f7573458ed210cd5ba0220ab635',
    meta: {
      family: 'flux1',
      defaults: { width: 1024, height: 1024, steps: 4, cfgScale: 1.0, sampler: 'euler' },
      capabilities: { txt2img: true, img2img: false, reference: false },
      useDiffusionModelFlag: true,
      companions: FLUX1_COMPANIONS,
    },
  },

  {
    id: 'flux-schnell',
    licence: LICENCES.apache2,
    category: 'image',
    name: 'Flux Schnell (Full Precision)',
    sizeBytes: 23_782_506_688,
    sizeLabel: '23.8 GB',
    // Full-precision flux1-schnell is diffusion-model-only (transformer without
    // bundled encoders) → needs the FLUX.1 companion set. Verify against a real
    // sd-cli whether any packaging is all-in-one (would toggle allInOne + -m).
    matchFileNames: ['flux-schnell.safetensors', 'flux1-schnell.safetensors'],
    sourceUrl: 'https://huggingface.co/black-forest-labs/FLUX.1-schnell',
    meta: {
      family: 'flux1',
      defaults: { width: 1024, height: 1024, steps: 4, cfgScale: 1.0, sampler: 'euler' },
      capabilities: { txt2img: true, img2img: false, reference: false },
      useDiffusionModelFlag: true,
      companions: FLUX1_COMPANIONS,
    },
  },

  {
    id: 'flux-dev-q4',
    licence: LICENCES.flux1DevNonCommercial,
    category: 'image',
    name: 'Flux.1 Dev Q4 (GGUF)',
    sizeBytes: 6_925_526_176,
    sizeLabel: '6.9 GB',
    matchFileNames: ['flux1-dev-q4_0.gguf'],
    sourceUrl: 'https://huggingface.co/leejet/FLUX.1-dev-gguf',
    downloadUrl: 'https://huggingface.co/leejet/FLUX.1-dev-gguf/resolve/main/flux1-dev-q4_0.gguf',
    sha256: '76f39405137fea92a617d83f5a9721870a03d1e75f233dc96b59cd50bbb45152',
    meta: {
      family: 'flux1',
      defaults: { width: 1024, height: 1024, steps: 20, cfgScale: 1.0, sampler: 'euler' },
      capabilities: { txt2img: true, img2img: true, reference: false },
      useDiffusionModelFlag: true,
      companions: FLUX1_COMPANIONS,
    },
  },

  {
    id: 'flux-dev-q8',
    licence: LICENCES.flux1DevNonCommercial,
    category: 'image',
    name: 'Flux.1 Dev Q8 (GGUF)',
    sizeBytes: 12_842_640_544,
    sizeLabel: '12.8 GB',
    matchFileNames: ['flux1-dev-q8_0.gguf'],
    sourceUrl: 'https://huggingface.co/leejet/FLUX.1-dev-gguf',
    downloadUrl: 'https://huggingface.co/leejet/FLUX.1-dev-gguf/resolve/main/flux1-dev-q8_0.gguf',
    sha256: 'f1a060bfcd0b5f57dbb0026ae123dc7ac3651972a9c3283e0e40026fb5fa6952',
    meta: {
      family: 'flux1',
      defaults: { width: 1024, height: 1024, steps: 20, cfgScale: 1.0, sampler: 'euler' },
      capabilities: { txt2img: true, img2img: true, reference: false },
      useDiffusionModelFlag: true,
      companions: FLUX1_COMPANIONS,
    },
  },

  {
    id: 'flux-fill-dev-q4',
    licence: LICENCES.flux1DevNonCommercial,
    category: 'image',
    name: 'Flux.1 Fill Dev Q4 (GGUF, Inpaint)',
    sizeBytes: 10_263_727_008,
    sizeLabel: '10.3 GB',
    matchFileNames: ['FLUX.1-Fill-dev-Q4_0.gguf'],
    sourceUrl: 'https://huggingface.co/gpustack/FLUX.1-Fill-dev-GGUF',
    downloadUrl: 'https://huggingface.co/gpustack/FLUX.1-Fill-dev-GGUF/resolve/main/FLUX.1-Fill-dev-Q4_0.gguf',
    sha256: 'a82901365cf0bf548039d08ab161c551952ed60e4cc21a20dca952a8ef0e8d4f',
    meta: {
      family: 'flux1',
      defaults: { width: 1024, height: 1024, steps: 20, cfgScale: 1.0, sampler: 'euler' },
      capabilities: { txt2img: true, img2img: true, reference: false },
      useDiffusionModelFlag: true,
      companions: FLUX1_COMPANIONS,
    },
  },
];
