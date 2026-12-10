/**
 * Companion-file resolution for the video library.
 *
 * Single-file companions (text encoder, VAE, CLIP vision, ...) are looked up
 * next to the model file first, then in the video models folder. A `lora`
 * companion (E4, e.g. a few-step LoRA) lives in `loras\<family>\` under the
 * video models folder and becomes `loras` (a folder plus prompt tags), not a path.
 */
import { existsSync } from 'fs';
import path from 'path';
import type {
  ResolvedVideoModel,
  VideoCompanionRequirement,
  VideoModelMeta,
} from '../../local-video-engine/types';
import { companionDirFor, resolveLoraCompanions, type MissingCompanionIssue } from './lora-companions';

/** Kinds that resolve to one path handed to one engine flag (every kind but `lora`). */
const KIND_TO_PATH_KEY: Record<
  Exclude<VideoCompanionRequirement['kind'], 'lora'>,
  keyof ResolvedVideoModel['companionPaths']
> = {
  vae: 'vae',
  t5xxl: 't5xxl',
  clip_vision: 'clipVision',
  llm: 'llm',
  audio_vae: 'audioVae',
  embeddings: 'embeddings',
};

function findCompanionFile(fileNames: string[], searchDirs: string[]): string | undefined {
  for (const dir of searchDirs) {
    for (const fileName of fileNames) {
      const candidate = path.join(dir, fileName);
      if (existsSync(candidate)) return candidate;
    }
  }
  return undefined;
}

export interface VideoCompanionResolution {
  companionPaths: ResolvedVideoModel['companionPaths'];
  /** The model's own LoRAs found on disk. Absent = none. */
  loras?: ResolvedVideoModel['loras'];
  issues: MissingCompanionIssue[];
}

/** Resolve every companion a video model declares. */
export function resolveVideoCompanions(
  meta: VideoModelMeta,
  modelDir: string,
  modelsRoot: string,
): VideoCompanionResolution {
  const companionPaths: ResolvedVideoModel['companionPaths'] = {};
  const issues: MissingCompanionIssue[] = [];

  const searchDirs = modelDir === modelsRoot ? [modelDir] : [modelDir, modelsRoot];

  for (const req of meta.companions ?? []) {
    if (req.kind === 'lora') continue; // resolved below, from the LoRA folder
    const found = findCompanionFile(req.fileNames, searchDirs);
    if (found) {
      companionPaths[KIND_TO_PATH_KEY[req.kind]] = found;
    } else {
      issues.push({
        code: 'missing-companion',
        kind: req.kind,
        expectedNames: req.fileNames,
        searchedDirs: searchDirs,
        sourceUrl: req.sourceUrl,
      });
    }
  }

  const lora = resolveLoraCompanions(meta.companions, modelsRoot, meta.family);

  return {
    companionPaths,
    ...(lora.loras ? { loras: lora.loras } : {}),
    issues: [...issues, ...lora.issues],
  };
}

/**
 * Companions of a model that are not yet on disk: a LoRA is looked for in its
 * family's LoRA folder, every other companion in the video models folder.
 */
export function missingVideoCompanions(
  meta: VideoModelMeta,
  modelsRoot: string,
): VideoCompanionRequirement[] {
  return (meta.companions ?? []).filter(
    (req) => !findCompanionFile(req.fileNames, [companionDirFor(req.kind, modelsRoot, meta.family)]),
  );
}
