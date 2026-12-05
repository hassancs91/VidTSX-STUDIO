/**
 * T02: the fit check of MOSS-Image grades the model plus its 5.7 GB Qwen3.5
 * encoder, so a small card is warned before the download; families that do
 * not opt in keep grading the main file alone.
 */
import { describe, expect, it } from 'vitest';
import { evaluateFit } from '@shared/model-library/fit';
import { SD_MODEL_CATALOG } from './model-registry';
import { FAMILY_PRESETS } from './family-presets';
import { declaredEncoderBytes, fitSizeBytes } from './fit-size';
import { sdMemoryInputForProfile } from './profile-memory-input';

const byId = (id: string) => {
  const p = SD_MODEL_CATALOG.find((x) => x.id === id);
  if (!p) throw new Error(id);
  return p;
};

describe('fitSizeBytes (T02)', () => {
  it('MOSS-Image Q4 counts the model and the encoder, not the VAE or the tokenizer', () => {
    const q4 = byId('moss-image-sft-q4');
    expect(declaredEncoderBytes(q4.meta)).toBe(5_680_522_464);
    expect(fitSizeBytes(q4.sizeBytes, q4.meta)).toBe(3_327_400_800 + 5_680_522_464);
  });

  it('a custom MOSS import (family preset companions) counts the encoder too', () => {
    expect(fitSizeBytes(3_000_000_000, FAMILY_PRESETS.moss)).toBe(3_000_000_000 + 5_680_522_464);
  });

  it('a family that does not opt in keeps the main file alone (Flux.1 has declared encoder sizes)', () => {
    const schnell = byId('flux-schnell-q2k');
    expect(declaredEncoderBytes(schnell.meta)).toBeGreaterThan(0);
    expect(fitSizeBytes(schnell.sizeBytes, schnell.meta)).toBe(schnell.sizeBytes);
  });

  it('a 6 GB card is warned for MOSS Q4 although the model file alone reads as fitting', () => {
    const q4 = byId('moss-image-sft-q4');
    const hw = { vramGB: 6, ramGB: 16 };
    expect(evaluateFit({ sizeBytes: q4.sizeBytes, minVramGB: 0 }, hw).level).toBe('ok');
    expect(evaluateFit({ sizeBytes: fitSizeBytes(q4.sizeBytes, q4.meta) }, hw).level).toBe('offload');
  });

  it('the whole-run badge input carries the encoder and VAE but no tokenizer', () => {
    const input = sdMemoryInputForProfile(byId('moss-image-sft-q8'));
    expect(input?.companions.map((c) => c.kind)).toEqual(['llm', 'vae']);
  });
});
