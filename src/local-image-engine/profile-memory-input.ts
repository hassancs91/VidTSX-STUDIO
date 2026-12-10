/**
 * The planner input of a CATALOGUE image model (not installed yet), built from
 * the sizes its profile declares instead of files on disk (X-I1a, catalogue
 * cards). Display only: it feeds the fit badge, never a generation.
 *
 * The installed-model twin is `sdMemoryInputFor` (offload-request.ts), which
 * reads the real file sizes. Both feed `estimateSdMemory`, so a card and the
 * row it becomes after the download read the same.
 */
import type { SdMemoryInput } from './memory-estimate';
import type { SdModelProfile } from './model-registry';

/**
 * `null` when a size the estimate needs is not declared (the main file, or a
 * text encoder / VAE companion): the card then keeps its ungraded verdict
 * rather than a guess. LoRA and tokenizer files are not part of the memory plan.
 */
export function sdMemoryInputForProfile(profile: SdModelProfile): SdMemoryInput | null {
  const { meta } = profile;
  if (!(profile.sizeBytes > 0)) return null;

  const companions: SdMemoryInput['companions'] = [];
  if (!meta.allInOne) {
    for (const companion of meta.companions ?? []) {
      // LoRAs are not in the memory plan (X28); a tokenizer is not weights.
      if (companion.kind === 'lora' || companion.kind === 'tokenizer') continue;
      const fileName = companion.fileNames[0];
      if (!fileName || !companion.sizeBytes) return null;
      companions.push({ kind: companion.kind, fileName, sizeBytes: companion.sizeBytes });
    }
  }

  return {
    family: meta.family,
    allInOne: meta.allInOne,
    model: { fileName: profile.matchFileNames?.[0] ?? profile.id, sizeBytes: profile.sizeBytes },
    companions,
    width: meta.defaults.width,
    height: meta.defaults.height,
  };
}
