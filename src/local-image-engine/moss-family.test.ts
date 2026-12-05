/**
 * MOSS-Image (release 1.5.3, T01): the `moss` family preset, its parameter
 * schema, and the sd-cli argument list the runner builds for it.
 */
import { readFileSync } from 'fs';
import path from 'path';
import { describe, expect, it } from 'vitest';
import { FAMILY_PRESETS, SD_FAMILIES } from './family-presets';
import { FAMILY_PARAM_SCHEMAS } from './family-param-schemas';
import { FAMILY_REQUIREMENTS } from './family-requirements';
import { MOSS_COMPANIONS } from './family-companions';
import { buildArgs } from './sd-cli-runner';
import type { ResolvedSdModel, SdGenerationRequest } from './types';

const preset = FAMILY_PRESETS.moss;

function mossResolved(overrides: Partial<ResolvedSdModel> = {}): ResolvedSdModel {
  return {
    modelId: 'moss-image-sft-q4',
    modelFilePath: 'D:/models/MOSS-Image-SFT-Q4_0.gguf',
    family: 'moss',
    defaults: preset.defaults,
    capabilities: preset.capabilities,
    useDiffusionModelFlag: true,
    companionPaths: {
      llm: 'D:/models/Qwen3.5-9B-Q4_K_M.gguf',
      vae: 'D:/models/flux2-vae.safetensors',
      tokenizer: 'D:/models/tokenizer_qwen3.5.json',
    },
    ...overrides,
  };
}

function req(overrides: Partial<SdGenerationRequest> = {}): SdGenerationRequest {
  return { operation: 'txt2img', prompt: 'a lighthouse at dusk', ...overrides };
}

function valAfter(args: string[], flag: string): string | undefined {
  const i = args.indexOf(flag);
  return i >= 0 ? args[i + 1] : undefined;
}

describe('moss family preset', () => {
  it('defaults to 1024x1024, 50 steps, CFG 3', () => {
    expect(preset.defaults).toMatchObject({ width: 1024, height: 1024, steps: 50, cfgScale: 3 });
  });

  it('is text-to-image only (no image-to-image, no reference inputs)', () => {
    expect(preset.capabilities).toEqual({ txt2img: true, img2img: false, reference: false });
    expect(FAMILY_PARAM_SCHEMAS.moss.maxReferences).toBe(0);
    expect(FAMILY_PARAM_SCHEMAS.moss.fields.map((f) => f.key)).not.toContain('strength');
  });

  it('needs the LLM encoder, the FLUX.2 VAE and the tokenizer, loaded with --diffusion-model', () => {
    expect(preset.useDiffusionModelFlag).toBe(true);
    expect(MOSS_COMPANIONS.map((c) => c.kind)).toEqual(['llm', 'vae', 'tokenizer']);
    expect(MOSS_COMPANIONS[0].fileNames).toContain('Qwen3.5-9B-Q4_K_M.gguf');
    expect(MOSS_COMPANIONS[1].fileNames).toContain('flux2-vae.safetensors');
    expect(MOSS_COMPANIONS[2].fileNames[0]).toBe('tokenizer_qwen3.5.json');
  });

  it('can be picked for a custom import and has a memory floor', () => {
    expect(SD_FAMILIES).toContain('moss');
    expect(FAMILY_REQUIREMENTS.moss.minVramGB).toBeGreaterThan(0);
  });
});

describe('buildArgs for a MOSS-Image job', () => {
  it('sends the model, the text encoder, the VAE and the tokenizer at the family defaults', () => {
    const args = buildArgs(mossResolved(), req(), 'D:/out.png');
    expect(valAfter(args, '--diffusion-model')).toBe('D:/models/MOSS-Image-SFT-Q4_0.gguf');
    expect(valAfter(args, '--llm')).toBe('D:/models/Qwen3.5-9B-Q4_K_M.gguf');
    expect(valAfter(args, '--vae')).toBe('D:/models/flux2-vae.safetensors');
    expect(valAfter(args, '--tokenizer')).toBe('D:/models/tokenizer_qwen3.5.json');
    expect(valAfter(args, '-W')).toBe('1024');
    expect(valAfter(args, '-H')).toBe('1024');
    expect(valAfter(args, '--steps')).toBe('50');
    expect(valAfter(args, '--cfg-scale')).toBe('3');
    expect(args).not.toContain('-m');
    expect(args).not.toContain('--clip_l');
    expect(args).not.toContain('--t5xxl');
    expect(args).not.toContain('--offload-to-cpu');
  });

  it('adds the offload pair when the request asks for CPU offload', () => {
    const args = buildArgs(mossResolved(), req({ offloadToCpu: true }), 'D:/out.png');
    expect(args).toContain('--offload-to-cpu');
    expect(valAfter(args, '--max-vram')).toBe('-1');
    expect(valAfter(args, '--tokenizer')).toBe('D:/models/tokenizer_qwen3.5.json');
  });

  it('sends no --tokenizer when no tokenizer was resolved (other families)', () => {
    const args = buildArgs(mossResolved({ companionPaths: { llm: 'q.gguf', vae: 'v.safetensors' } }), req(), 'o.png');
    expect(args).not.toContain('--tokenizer');
  });
});

describe('the pinned engine knows every flag a MOSS job sends', () => {
  const help = readFileSync(path.join(__dirname, '__fixtures__', 'sd-cli-help-master-1106-532d2c1.txt'), 'utf8');
  const helpFlags = new Set([...help.matchAll(/(?:^|\s)(--?[A-Za-z][A-Za-z0-9_-]*)/g)].map((m) => m[1]));

  it('with and without offload', () => {
    const flags = [
      ...buildArgs(mossResolved(), req({ negativePrompt: 'blur', seed: 7 }), 'o.png'),
      ...buildArgs(mossResolved(), req({ offloadToCpu: true }), 'o.png'),
    ].filter((a) => /^--?[A-Za-z]/.test(a));
    expect(flags.length).toBeGreaterThan(10);
    expect(flags.filter((f) => !helpFlags.has(f))).toEqual([]);
  });
});
