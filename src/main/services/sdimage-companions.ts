/**
 * Companion-file resolution for the image library (design §5).
 *
 * Flux models need companion files (text encoders, VAE) resolved to absolute
 * paths at generation time. They are looked up next to the model file first,
 * then in the models-folder root (which gives free sharing — one
 * `t5xxl_fp16.safetensors` serves every FLUX.1 model in the folder).
 *
 * A `lora` companion is different (E4): it lives in `loras\<family>\` under the
 * models folder and becomes `loras` (a folder plus prompt tags), not a path.
 */
import { existsSync } from 'fs';
import path from 'path';
import type { CompanionRequirement, ResolvedSdModel, SdModelMeta } from '../../local-image-engine/types';
import { SD_MODEL_CATALOG } from '../../local-image-engine/model-registry';
import { FAMILY_PRESETS } from '../../local-image-engine/family-presets';
import { incompleteFileIssue, type IncompleteFileIssue } from './model-file-integrity';
import { companionDirFor, resolveLoraCompanions, type MissingCompanionIssue } from './lora-companions';

function incompleteCompanion(req: CompanionRequirement, filePath: string): IncompleteFileIssue | null {
  return incompleteFileIssue(req.kind, filePath, req.sizeBytes, req.fileNames[0]);
}

export type CompanionKind = CompanionRequirement['kind'];

/** Companion filenames that a scanned file might be, mapped to their kind. */
export function buildCompanionFileKinds(): Record<string, string> {
  const map: Record<string, string> = {};

  const addRequirement = (req: CompanionRequirement): void => {
    for (const name of req.fileNames) {
      map[name.toLowerCase()] = req.kind;
    }
  };

  for (const profile of SD_MODEL_CATALOG) {
    for (const req of profile.meta.companions ?? []) {
      addRequirement(req);
    }
  }
  for (const preset of Object.values(FAMILY_PRESETS)) {
    for (const req of preset.companions ?? []) {
      addRequirement(req);
    }
  }

  return map;
}

/** Kinds that resolve to one path handed to one engine flag (every kind but `lora`). */
const KIND_TO_PATH_KEY: Record<Exclude<CompanionKind, 'lora'>, keyof ResolvedSdModel['companionPaths']> = {
  vae: 'vae',
  llm: 'llm',
  clip_l: 'clipL',
  t5xxl: 't5xxl',
  tokenizer: 'tokenizer',
};

/** Distinct search directories: the model's own dir, then the models root. */
function searchDirsFor(modelDir: string, modelsRoot: string): string[] {
  return modelDir === modelsRoot ? [modelDir] : [modelDir, modelsRoot];
}

function findCompanionFile(fileNames: string[], searchDirs: string[]): string | undefined {
  for (const dir of searchDirs) {
    for (const fileName of fileNames) {
      const candidate = path.join(dir, fileName);
      if (existsSync(candidate)) return candidate;
    }
  }
  return undefined;
}

export interface CompanionResolution {
  companionPaths: ResolvedSdModel['companionPaths'];
  /** The model's own LoRAs found on disk. Absent = none. */
  loras?: ResolvedSdModel['loras'];
  issues: MissingCompanionIssue[];
  /** Companions on disk but cut short of their catalogue size (T84). */
  incomplete: IncompleteFileIssue[];
}

/**
 * Resolve every required companion for a model. All-in-one checkpoints and
 * models with no declared companions resolve to `{}` with no issues.
 */
export function resolveCompanions(
  meta: SdModelMeta,
  modelDir: string,
  modelsRoot: string,
): CompanionResolution {
  const companionPaths: ResolvedSdModel['companionPaths'] = {};
  const issues: MissingCompanionIssue[] = [];
  const incompleteFiles: IncompleteFileIssue[] = [];

  if (meta.allInOne || !meta.companions || meta.companions.length === 0) {
    return { companionPaths, issues, incomplete: incompleteFiles };
  }

  const searchDirs = searchDirsFor(modelDir, modelsRoot);

  for (const req of meta.companions) {
    if (req.kind === 'lora') continue; // resolved below, from the LoRA folder
    const found = findCompanionFile(req.fileNames, searchDirs);
    const incomplete = found ? incompleteCompanion(req, found) : null;
    if (incomplete) {
      incompleteFiles.push(incomplete);
    } else if (found) {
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
    incomplete: incompleteFiles,
  };
}

/**
 * Companions of a model that are not yet on disk (or are cut short) (searched in the models-folder
 * root, where companions are shared across every model in the folder; a LoRA in
 * its family's LoRA folder). All-in-one checkpoints declare none. Drives the
 * one-click download — it fetches only what is missing, so a shared `t5xxl` is
 * downloaded once and reused by every Flux model.
 */
export function missingCompanionsFor(
  meta: SdModelMeta,
  modelsRoot: string,
): CompanionRequirement[] {
  if (meta.allInOne || !meta.companions || meta.companions.length === 0) return [];
  return meta.companions.filter((req) => {
    const found = findCompanionFile(req.fileNames, [companionDirFor(req.kind, modelsRoot, meta.family)]);
    // An incomplete file counts as missing, so "Download files" fetches it again (T84).
    return !found || incompleteCompanion(req, found) !== null;
  });
}
