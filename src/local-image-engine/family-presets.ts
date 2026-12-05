import type { SdModelFamily, SdModelMeta } from './types';
import { FLUX1_COMPANIONS, FLUX2_COMPANIONS, MOSS_COMPANIONS } from './family-companions';

/**
 * Family presets (design §3.2) — the starting point for custom imports and the
 * source of companion requirements / preflight links. Per-model `meta` on a
 * profile always overrides the preset; the Set-up dialog's `allInOne` toggle
 * clears companions and switches FLUX.1 to `-m`.
 *
 * Companion files live in family-companions.ts, the per-family parameter
 * schemas in family-param-schemas.ts and the hardware floors in
 * family-requirements.ts.
 */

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
