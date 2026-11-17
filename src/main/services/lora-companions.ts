/**
 * LoRA companions (E4), shared by the image and the video library.
 *
 * The engine reads LoRA files from ONE folder per run (`--lora-model-dir`), so
 * every `lora` companion of a model lives in `<models folder>\loras\<family>\`
 * and nowhere else. The files found there become `resolved.loras` (the folder
 * plus one prompt tag per file); a missing one is a `missing-companion` issue
 * like any other companion.
 *
 * The folder sits under the user's models folder (settings), not under
 * `userData\sd-cli\`, where an engine install deletes files.
 */
import { existsSync } from 'fs';
import path from 'path';
import type { ModelIssue } from '@shared/model-library/types';
import { loraNameOf } from '../../local-image-engine/lora-args';
import type { LoraUse, ResolvedLoras } from '../../local-image-engine/types';

/** Name of the folder, under a models folder, that holds one sub-folder of LoRAs per family. */
export const LORA_FOLDER = 'loras';

export type MissingCompanionIssue = Extract<ModelIssue, { code: 'missing-companion' }>;

/** The part of a companion requirement this module reads (image and video share it). */
export interface LoraCompanionSpec {
  kind: string;
  fileNames: string[];
  sourceUrl: string;
  /** Strength written into the prompt tag. Absent = the default (1.0). */
  strength?: number;
}

export interface LoraResolution {
  /** Absent when the model has no LoRA on disk. */
  loras?: ResolvedLoras;
  issues: MissingCompanionIssue[];
}

/** The one folder the LoRAs of a family live in. */
export function loraDirFor(modelsRoot: string, family: string): string {
  return path.join(modelsRoot, LORA_FOLDER, family);
}

/** Folder a companion file belongs in: a LoRA in its family's LoRA folder, the rest in the models folder. */
export function companionDirFor(kind: string, modelsRoot: string, family: string): string {
  return kind === 'lora' ? loraDirFor(modelsRoot, family) : modelsRoot;
}

/** Where to put a missing companion, for the error a user reads. */
export function companionPlaceHint(issue: MissingCompanionIssue, otherwise: string): string {
  return issue.kind === 'lora' ? `Place it in ${issue.searchedDirs[0]}.` : otherwise;
}

/**
 * Resolve the `lora` companions among `companions` (other kinds are skipped).
 * The tag name of a LoRA is its file name without the last extension.
 */
export function resolveLoraCompanions(
  companions: readonly LoraCompanionSpec[] | undefined,
  modelsRoot: string,
  family: string,
): LoraResolution {
  const dir = loraDirFor(modelsRoot, family);
  const uses: LoraUse[] = [];
  const issues: MissingCompanionIssue[] = [];

  for (const req of companions ?? []) {
    if (req.kind !== 'lora') continue;
    const found = req.fileNames.find((fileName) => existsSync(path.join(dir, fileName)));
    if (found) {
      uses.push({
        name: loraNameOf(found),
        ...(req.strength !== undefined ? { strength: req.strength } : {}),
      });
    } else {
      issues.push({
        code: 'missing-companion',
        kind: 'lora',
        expectedNames: req.fileNames,
        searchedDirs: [dir],
        sourceUrl: req.sourceUrl,
      });
    }
  }

  return { ...(uses.length > 0 ? { loras: { dir, uses } } : {}), issues };
}
