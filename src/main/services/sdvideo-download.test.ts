/**
 * Video model downloads: the full set (model + missing companions) and the
 * companions-only set for a model that is already installed (X29 — a model
 * that gains a few-step LoRA must not download its multi-GB model file again).
 */
import path from 'path';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ModelLibraryError } from '@shared/model-library/types';
import { FEW_STEP_PLANS } from '../../local-video-engine/few-step-loras';
import { VIDEO_MODEL_CATALOG, WAN21_COMPANIONS } from '../../local-video-engine/model-registry';
import type { VideoCompanionRequirement } from '../../local-video-engine/types';
import { loraDirFor } from './lora-companions';

const h = vi.hoisted(() => ({
  enqueueDownload: vi.fn(),
  videoProfileById: vi.fn(),
  missingCompanionsFor: vi.fn(),
  getVideoModelsDir: vi.fn(),
  mkdir: vi.fn(),
}));

vi.mock('fs/promises', () => ({ default: { mkdir: h.mkdir } }));
vi.mock('./download-manager', () => ({ enqueueDownload: h.enqueueDownload }));
vi.mock('./sdvideo-library', () => ({
  videoProfileById: h.videoProfileById,
  missingCompanionsFor: h.missingCompanionsFor,
  getVideoModelsDir: h.getVideoModelsDir,
}));

import { downloadVideoModelCompanions, downloadVideoProfileModel } from './sdvideo-download';

const MODEL_ID = 'wan21-t2v-1.3b-q4';
const MODELS_DIR = path.join('X:', 'models', 'video');

function profile() {
  const found = VIDEO_MODEL_CATALOG.find((p) => p.id === MODEL_ID);
  if (!found) throw new Error(`catalogue has no ${MODEL_ID}`);
  return found;
}

function vae(): VideoCompanionRequirement {
  const found = WAN21_COMPANIONS.find((c) => c.kind === 'vae');
  if (!found) throw new Error('WAN21_COMPANIONS has no VAE');
  return found;
}

const lora = FEW_STEP_PLANS[MODEL_ID].lora;

interface EnqueuedTask {
  id: string;
  url: string;
  destPath: string;
  finalizePath: string;
  sha256?: string;
  metadata: { modelId: string; type: string; fileLabel: string; fileStep: string };
}

function enqueued(): EnqueuedTask[] {
  return h.enqueueDownload.mock.calls.map((call) => call[0] as EnqueuedTask);
}

beforeEach(() => {
  vi.clearAllMocks();
  h.videoProfileById.mockImplementation((id: string) => (id === MODEL_ID ? profile() : undefined));
  h.getVideoModelsDir.mockResolvedValue(MODELS_DIR);
  h.missingCompanionsFor.mockResolvedValue([]);
  h.enqueueDownload.mockResolvedValue(undefined);
  h.mkdir.mockResolvedValue(undefined);
});

describe('downloadVideoModelCompanions (X29)', () => {
  it('answers the typed error for an unknown model id and starts no download', async () => {
    const run = downloadVideoModelCompanions('no-such-model');
    await expect(run).rejects.toBeInstanceOf(ModelLibraryError);
    await expect(run).rejects.toMatchObject({ code: 'unknown-model' });
    expect(h.enqueueDownload).not.toHaveBeenCalled();
  });

  it('returns without a download when nothing is missing', async () => {
    await expect(downloadVideoModelCompanions(MODEL_ID)).resolves.toBeUndefined();
    expect(h.enqueueDownload).not.toHaveBeenCalled();
  });

  it('fetches a missing LoRA alone, into its family folder, with its sha256', async () => {
    h.missingCompanionsFor.mockResolvedValue([lora]);
    await downloadVideoModelCompanions(MODEL_ID);

    const loraDir = loraDirFor(MODELS_DIR, profile().meta.family);
    const finalPath = path.join(loraDir, lora.fileNames[0]);
    expect(enqueued()).toEqual([
      {
        id: `sdvideo-companion-${lora.fileNames[0].toLowerCase()}`,
        url: lora.downloadUrl,
        destPath: `${finalPath}.part`,
        finalizePath: finalPath,
        sha256: lora.sha256,
        metadata: { modelId: MODEL_ID, type: 'sdvideo-model', fileLabel: 'LoRA', fileStep: '1/1' },
      },
    ]);
    expect(lora.sha256).toMatch(/^[0-9a-f]{64}$/);
    expect(h.mkdir).toHaveBeenCalledWith(loraDir, { recursive: true });
  });

  it('never enqueues the model file', async () => {
    h.missingCompanionsFor.mockResolvedValue([vae(), lora]);
    await downloadVideoModelCompanions(MODEL_ID);

    const tasks = enqueued();
    expect(profile().downloadUrl).toBeTruthy();
    expect(tasks.map((t) => t.url)).not.toContain(profile().downloadUrl);
    expect(tasks.some((t) => t.id.startsWith('sdvideo-model-'))).toBe(false);
  });

  it('keeps the order of the missing list and counts the steps over the companions only', async () => {
    h.missingCompanionsFor.mockResolvedValue([vae(), lora]);
    await downloadVideoModelCompanions(MODEL_ID);

    const tasks = enqueued();
    expect(tasks.map((t) => t.url)).toEqual([vae().downloadUrl, lora.downloadUrl]);
    expect(tasks.map((t) => t.metadata.fileStep)).toEqual(['1/2', '2/2']);
    expect(tasks.map((t) => t.metadata.fileLabel)).toEqual(['VAE', 'LoRA']);
    // A plain companion lands in the models folder root, shared by every model.
    expect(tasks[0].finalizePath).toBe(path.join(MODELS_DIR, vae().fileNames[0]));
  });

  it('skips a companion that has no direct download', async () => {
    const linkOnly: VideoCompanionRequirement = { ...vae() };
    delete linkOnly.downloadUrl;
    h.missingCompanionsFor.mockResolvedValue([linkOnly]);

    await expect(downloadVideoModelCompanions(MODEL_ID)).resolves.toBeUndefined();
    expect(h.enqueueDownload).not.toHaveBeenCalled();
  });

  it('reports progress with the model id and the file label', async () => {
    h.missingCompanionsFor.mockResolvedValue([lora]);
    h.enqueueDownload.mockImplementation(
      async (
        _task: EnqueuedTask,
        onTaskProgress?: (p: { percent: number; downloadedBytes: number; totalBytes: number }) => void,
      ) => {
        onTaskProgress?.({ percent: 50, downloadedBytes: 5, totalBytes: 10 });
      },
    );
    const onProgress = vi.fn();
    await downloadVideoModelCompanions(MODEL_ID, onProgress);

    expect(onProgress).toHaveBeenCalledWith({
      modelId: MODEL_ID,
      percent: 50,
      downloadedBytes: 5,
      totalBytes: 10,
      fileLabel: 'LoRA',
    });
  });

  it('lets a failed download reach the caller', async () => {
    h.missingCompanionsFor.mockResolvedValue([lora]);
    h.enqueueDownload.mockRejectedValue(new Error('sha256 mismatch'));
    await expect(downloadVideoModelCompanions(MODEL_ID)).rejects.toThrow('sha256 mismatch');
  });
});

describe('downloadVideoProfileModel (unchanged by X29)', () => {
  it('fetches the model file first, then the missing companions, and answers the model path', async () => {
    h.missingCompanionsFor.mockResolvedValue([lora]);
    const result = await downloadVideoProfileModel(MODEL_ID);

    const tasks = enqueued();
    expect(tasks.map((t) => t.url)).toEqual([profile().downloadUrl, lora.downloadUrl]);
    expect(tasks.map((t) => t.id)).toEqual([
      `sdvideo-model-${MODEL_ID}`,
      `sdvideo-companion-${lora.fileNames[0].toLowerCase()}`,
    ]);
    expect(tasks.map((t) => t.metadata.fileStep)).toEqual(['1/2', '2/2']);
    expect(tasks.map((t) => t.metadata.fileLabel)).toEqual(['Model', 'LoRA']);
    expect(result).toBe(tasks[0].finalizePath);
    expect(path.dirname(result)).toBe(MODELS_DIR);
  });

  it('answers the typed error for an unknown model id', async () => {
    await expect(downloadVideoProfileModel('no-such-model')).rejects.toMatchObject({ code: 'unknown-model' });
    expect(h.enqueueDownload).not.toHaveBeenCalled();
  });
});
