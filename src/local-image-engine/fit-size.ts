/**
 * The byte size the fit check grades for an image model (T02): the main file,
 * plus the declared text-encoder companions when the family opts in
 * (`FAMILY_REQUIREMENTS[family].countEncoders`). MOSS-Image's Qwen3.5 9B
 * encoder (5.7 GB) outweighs its 3.3 GB model, so the model alone would read
 * "Fits" on a card the run does not fit. The VAE, a tokenizer and LoRAs are not
 * counted: the whole-run badge (memory-estimate) already prices the VAE.
 */
import { FAMILY_REQUIREMENTS } from './family-requirements';
import type { CompanionRequirement, SdModelMeta } from './types';

const ENCODER_KINDS: ReadonlySet<CompanionRequirement['kind']> = new Set(['clip_l', 't5xxl', 'llm']);

/** Sum of the declared sizes of the model's text-encoder companions (0 when undeclared). */
export function declaredEncoderBytes(meta: SdModelMeta): number {
  if (meta.allInOne) return 0;
  let total = 0;
  for (const companion of meta.companions ?? []) {
    if (ENCODER_KINDS.has(companion.kind) && companion.sizeBytes && companion.sizeBytes > 0) {
      total += companion.sizeBytes;
    }
  }
  return total;
}

/** `modelBytes`, plus the encoders when the model's family counts them. */
export function fitSizeBytes(modelBytes: number, meta: SdModelMeta): number {
  const counts = FAMILY_REQUIREMENTS[meta.family]?.countEncoders === true;
  return counts ? modelBytes + declaredEncoderBytes(meta) : modelBytes;
}
