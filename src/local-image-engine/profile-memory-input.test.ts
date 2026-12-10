/**
 * X-I1a, catalogue cards — the planner input of a model that is not installed
 * comes from the sizes its profile declares. A size that is not declared means
 * "no input" (the card keeps its ungraded verdict), never a guess.
 */
import { describe, expect, it } from 'vitest';
import { SD_MODEL_CATALOG, type SdModelProfile } from './model-registry';
import { sdMemoryInputForProfile } from './profile-memory-input';
import type { CompanionRequirement, SdModelMeta } from './types';

const LINK = { sourceUrl: 'https://example.invalid/file', sizeLabel: '' };
const COMPANIONS: CompanionRequirement[] = [
  { ...LINK, kind: 'clip_l', fileNames: ['clip_l.safetensors'], sizeBytes: 246_144_152 },
  { ...LINK, kind: 't5xxl', fileNames: ['t5xxl_fp8_e4m3fn.safetensors', 't5xxl_fp16.safetensors'], sizeBytes: 4_893_934_904 },
  { ...LINK, kind: 'vae', fileNames: ['ae.safetensors'], sizeBytes: 335_304_388 },
  { ...LINK, kind: 'lora', fileNames: ['speed.safetensors'] },
];

function profile(meta: Partial<SdModelMeta> = {}, sizeBytes = 6_884_606_880): SdModelProfile {
  return {
    id: 'flux-card',
    category: 'image',
    name: 'Flux card',
    sizeBytes,
    sizeLabel: '6.9 GB',
    sourceUrl: LINK.sourceUrl,
    matchFileNames: ['flux1-schnell-q4_0.gguf'],
    meta: {
      family: 'flux1',
      defaults: { width: 1024, height: 768, steps: 4, cfgScale: 1, sampler: 'euler' },
      capabilities: { txt2img: true, img2img: false, reference: false },
      useDiffusionModelFlag: true,
      companions: COMPANIONS,
      ...meta,
    },
  } as SdModelProfile;
}

describe('sdMemoryInputForProfile', () => {
  it('uses the declared sizes, the preferred file names and the default size; a LoRA is left out', () => {
    expect(sdMemoryInputForProfile(profile())).toEqual({
      family: 'flux1',
      model: { fileName: 'flux1-schnell-q4_0.gguf', sizeBytes: 6_884_606_880 },
      companions: [
        { kind: 'clip_l', fileName: 'clip_l.safetensors', sizeBytes: 246_144_152 },
        { kind: 't5xxl', fileName: 't5xxl_fp8_e4m3fn.safetensors', sizeBytes: 4_893_934_904 },
        { kind: 'vae', fileName: 'ae.safetensors', sizeBytes: 335_304_388 },
      ],
      width: 1024,
      height: 768,
    });
  });

  it('an all-in-one checkpoint has no companion files', () => {
    const input = sdMemoryInputForProfile(profile({ allInOne: true }));
    expect(input?.allInOne).toBe(true);
    expect(input?.companions).toEqual([]);
  });

  it('a model with no companions is graded on its main file and the default size', () => {
    expect(sdMemoryInputForProfile(profile({ companions: undefined }))?.companions).toEqual([]);
  });

  it('answers null when a companion declares no size', () => {
    const [clip, t5, vae] = COMPANIONS;
    const noSize: CompanionRequirement = { ...LINK, kind: 't5xxl', fileNames: t5.fileNames };
    expect(sdMemoryInputForProfile(profile({ companions: [clip, noSize, vae] }))).toBeNull();
  });

  it('answers null when the main file declares no size', () => {
    expect(sdMemoryInputForProfile(profile({}, 0))).toBeNull();
  });
});

describe('sdMemoryInputForProfile over the shipped image catalogue', () => {
  it('pins the cards that stay ungraded (a companion with no declared size)', () => {
    const ungraded = SD_MODEL_CATALOG.filter((p) => sdMemoryInputForProfile(p) === null).map((p) => p.id);
    // 2026-11-17: the three FLUX.2 klein cards. Every other card is graded on the whole run.
    expect(ungraded).toEqual(['flux2-klein-4b-q4', 'flux2-klein-4b-q8', 'flux2-klein-9b-q4']);
  });

  it('a graded card counts every companion that is not a LoRA or a tokenizer', () => {
    for (const p of SD_MODEL_CATALOG) {
      const input = sdMemoryInputForProfile(p);
      if (!input) continue;
      const expected = p.meta.allInOne ? 0 : (p.meta.companions ?? []).filter((c) => c.kind !== 'lora' && c.kind !== 'tokenizer').length;
      expect(input.companions.length, p.id).toBe(expected);
      expect(input.model.sizeBytes, p.id).toBeGreaterThan(0);
      expect(input.width * input.height, p.id).toBeGreaterThan(0);
    }
  });
});
