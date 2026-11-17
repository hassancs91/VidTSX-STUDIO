/**
 * One-click download for video model profiles. Unlike the image D1 flow
 * (single file), a Wan profile is only usable with its companions (umt5 text
 * encoder + VAE), so a profile download fetches the model file AND any
 * companions missing from the folder — sequentially, each as its own
 * download-manager task following the README pattern (.part + finalizePath).
 *
 * Companions land in the models-folder root under their canonical names, so
 * they are shared by every Wan model (and skipped on the next profile
 * download). Progress events carry `metadata.fileLabel` + `fileStep` so the
 * renderer can show which file of the set is downloading.
 *
 * An installed model whose catalogue entry gained a companion (a few-step
 * LoRA) fetches only what is missing: `downloadVideoModelCompanions`.
 */
import fs from 'fs/promises';
import path from 'path';
import { ModelLibraryError } from '@shared/model-library/types';
import type { VideoCompanionRequirement, VideoDownloadProgress } from '../../local-video-engine/types';
import { enqueueDownload } from './download-manager';
import { getVideoModelsDir, missingCompanionsFor, videoProfileById } from './sdvideo-library';
import { loraDirFor } from './lora-companions';
import { assertLicencesAccepted } from './licence-guard';

type ProgressCallback = (progress: VideoDownloadProgress) => void;

interface DownloadFile {
  url: string;
  fileName: string;
  label: string;
  /** Stable engine task id — companions share one id across profiles. */
  taskId: string;
  /** Destination folder when it is not the models folder (a LoRA goes to its family's LoRA folder). */
  dir?: string;
  /** Catalogue sha256 (hex); the engine refuses to reveal a file that does not match. */
  sha256?: string;
}

const COMPANION_LABELS: Record<string, string> = {
  t5xxl: 'Text encoder',
  vae: 'VAE',
  clip_vision: 'CLIP vision',
  llm: 'LLM encoder',
  audio_vae: 'Audio VAE',
  embeddings: 'Embeddings connectors',
  lora: 'LoRA',
};

function companionLabel(kind: string): string {
  return COMPANION_LABELS[kind] ?? kind;
}

/** The download entries of the missing companions that have a direct link. */
function companionDownloads(
  missing: VideoCompanionRequirement[],
  modelsDir: string,
  family: string,
): DownloadFile[] {
  const files: DownloadFile[] = [];
  for (const companion of missing) {
    if (!companion.downloadUrl) continue; // link-only companion — surfaced as an issue after scan
    files.push({
      url: companion.downloadUrl,
      fileName: companion.fileNames[0],
      label: companionLabel(companion.kind),
      taskId: `sdvideo-companion-${companion.fileNames[0].toLowerCase()}`,
      ...(companion.kind === 'lora' ? { dir: loraDirFor(modelsDir, family) } : {}),
      ...(companion.sha256 ? { sha256: companion.sha256 } : {}),
    });
  }
  return files;
}

/** Runs the set one file after the other; a failed file stops the set and reaches the caller. */
async function runDownloadSet(
  files: DownloadFile[],
  modelsDir: string,
  profileId: string,
  onProgress?: ProgressCallback,
): Promise<void> {
  for (let i = 0; i < files.length; i++) {
    const file = files[i];
    const finalPath = path.join(file.dir ?? modelsDir, file.fileName);
    if (file.dir) await fs.mkdir(file.dir, { recursive: true });

    await enqueueDownload(
      {
        id: file.taskId,
        url: file.url,
        destPath: `${finalPath}.part`,
        finalizePath: finalPath,
        ...(file.sha256 ? { sha256: file.sha256 } : {}),
        metadata: {
          modelId: profileId,
          type: 'sdvideo-model',
          fileLabel: file.label,
          fileStep: `${i + 1}/${files.length}`,
        },
      },
      onProgress
        ? (progress) =>
            onProgress({
              modelId: profileId,
              percent: progress.percent,
              downloadedBytes: progress.downloadedBytes,
              totalBytes: progress.totalBytes,
              fileLabel: file.label,
            })
        : undefined,
    );
  }
}

export async function downloadVideoProfileModel(
  profileId: string,
  onProgress?: ProgressCallback,
): Promise<string> {
  const profile = videoProfileById(profileId);
  if (!profile) {
    throw new ModelLibraryError('unknown-model', `Unknown video model: ${profileId}`);
  }
  // Main is the guard behind the licence dialog (X73): a catalogue model whose
  // licence, or a companion's, needs acceptance is not downloaded without it.
  await assertLicencesAccepted(profile);
  if (!profile.downloadUrl) {
    throw new ModelLibraryError(
      'import-failed',
      `"${profile.name}" has no direct download — get it from ${profile.sourceUrl} and drop it into your video models folder.`,
    );
  }

  const modelsDir = await getVideoModelsDir();
  await fs.mkdir(modelsDir, { recursive: true });

  const files: DownloadFile[] = [
    {
      url: profile.downloadUrl,
      fileName: profile.matchFileNames?.[0] ?? path.basename(profile.downloadUrl.split('?')[0]),
      label: 'Model',
      taskId: `sdvideo-model-${profileId}`,
    },
    ...companionDownloads(await missingCompanionsFor(profile), modelsDir, profile.meta.family),
  ];

  await runDownloadSet(files, modelsDir, profileId, onProgress);
  return path.join(modelsDir, files[0].fileName);
}

/**
 * Fetch only the missing companion files of a catalogue model — the "download
 * missing files" action on an installed row (every installed video row carries
 * its profile id). The model file is never part of the set. Returns without a
 * download when nothing is missing or nothing missing has a direct link.
 */
export async function downloadVideoModelCompanions(
  profileId: string,
  onProgress?: ProgressCallback,
): Promise<void> {
  const profile = videoProfileById(profileId);
  if (!profile) {
    throw new ModelLibraryError('unknown-model', `Unknown video model: ${profileId}`);
  }
  // "Download missing files" sits behind the same guard as the full download (X74).
  await assertLicencesAccepted(profile);

  const modelsDir = await getVideoModelsDir();
  const files = companionDownloads(await missingCompanionsFor(profile), modelsDir, profile.meta.family);
  if (files.length === 0) return;

  await fs.mkdir(modelsDir, { recursive: true });
  await runDownloadSet(files, modelsDir, profileId, onProgress);
}
