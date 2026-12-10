// The local whisper.cpp models: plain data with no electron import, so a test
// can read the list. whisper.ts adds the installed state and does the downloads.
//
// The files are the ggml conversions of OpenAI's Whisper models published in
// ggerganov/whisper.cpp on Hugging Face. Licence, read on 2026-11-17: that repo
// is tagged MIT, and the LICENSE files of openai/whisper and ggml-org/whisper.cpp
// on GitHub are MIT.
import { LICENCES } from '../../shared/model-library/licences';
import type { ModelLicence } from '../../shared/model-library/licence';

export interface WhisperModelDefinition {
  id: string;
  name: string;
  size: string;
  sizeBytes: number;
  /** Required: a new entry without a licence does not compile. */
  licence: ModelLicence;
}

// Exact byte counts from the ggerganov/whisper.cpp LFS pointers (2026-09-05).
export const WHISPER_MODEL_DEFINITIONS: readonly WhisperModelDefinition[] = [
  { id: 'tiny', name: 'Tiny', size: '75 MB', sizeBytes: 77_691_713, licence: LICENCES.mit },
  { id: 'base', name: 'Base', size: '142 MB', sizeBytes: 147_951_465, licence: LICENCES.mit },
  { id: 'small', name: 'Small', size: '466 MB', sizeBytes: 487_601_967, licence: LICENCES.mit },
  { id: 'medium', name: 'Medium', size: '1.5 GB', sizeBytes: 1_533_763_059, licence: LICENCES.mit },
  { id: 'large-v3', name: 'Large-v3', size: '3.1 GB', sizeBytes: 3_095_033_483, licence: LICENCES.mit },
];
