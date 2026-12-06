// MOSS-Image one-click download (T02): one click on the catalogue card fetches
// the model and its three companions (Qwen3.5 9B encoder, FLUX.2 VAE,
// tokenizer); a companion already on disk is not fetched again; a download that
// stops halfway leaves the model "needs files" (never ready) and a retry
// fetches only what is still missing.
import { mkdtempSync, rmSync, writeFileSync } from 'fs';
import os from 'os';
import path from 'path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const h = vi.hoisted(() => ({
  enqueueDownload: vi.fn(),
  getImageModelsDir: vi.fn(),
  getLastScan: vi.fn(),
  scanImageLibrary: vi.fn(),
}));

vi.mock('./download-manager', () => ({ enqueueDownload: h.enqueueDownload }));
vi.mock('./sdimage-library', () => ({
  getImageModelsDir: h.getImageModelsDir,
  getLastScan: h.getLastScan,
  scanImageLibrary: h.scanImageLibrary,
}));
// These tests write one-byte stand-ins for multi-GB files; the cut-off-file check
// (T84, model-file-integrity.test.ts) is switched off here so they test presence only.
vi.mock('./model-file-integrity', () => ({ incompleteFileIssue: () => null }));
vi.mock('./licence-acks', () => ({ getAcceptedLicenceIds: vi.fn().mockResolvedValue([]) }));

import { SD_MODEL_CATALOG } from '../../local-image-engine/model-registry';
import { downloadModelCompanions, downloadProfileModel } from './sdimage-download';
import { resolveCompanions } from './sdimage-companions';

interface Task {
  id: string;
  url: string;
  finalizePath: string;
  sha256?: string;
}

let modelsDir = '';
const tasks = (): Task[] => h.enqueueDownload.mock.calls.map((c) => c[0] as Task);
const names = (): string[] => tasks().map((t) => path.basename(t.finalizePath));

/** The engine writes the final file only on success; this stand-in does the same. */
function engineThatFinishes(failOn?: string) {
  return async (task: Task) => {
    if (failOn && path.basename(task.finalizePath) === failOn) {
      throw new Error('socket hang up');
    }
    writeFileSync(task.finalizePath, 'x');
  };
}

const mossQ4 = () => {
  const profile = SD_MODEL_CATALOG.find((p) => p.id === 'moss-image-sft-q4');
  if (!profile) throw new Error('moss-image-sft-q4 missing from the catalogue');
  return profile;
};

beforeEach(() => {
  vi.clearAllMocks();
  modelsDir = mkdtempSync(path.join(os.tmpdir(), 'vidtsx-moss-dl-'));
  h.getImageModelsDir.mockResolvedValue(modelsDir);
  h.enqueueDownload.mockImplementation(engineThatFinishes());
});

afterEach(() => {
  rmSync(modelsDir, { recursive: true, force: true });
});

describe('MOSS-Image one-click download (T02)', () => {
  it('fetches the model, the encoder, the VAE and the tokenizer, each with its catalogue sha256', async () => {
    const finalPath = await downloadProfileModel('moss-image-sft-q4');

    expect(finalPath).toBe(path.join(modelsDir, 'MOSS-Image-SFT-Q4_0.gguf'));
    expect(names()).toEqual([
      'MOSS-Image-SFT-Q4_0.gguf',
      'Qwen3.5-9B-Q4_K_M.gguf',
      'flux2-vae.safetensors',
      'tokenizer_qwen3.5.json',
    ]);
    for (const task of tasks()) {
      expect(task.sha256, task.id).toMatch(/^[0-9a-f]{64}$/);
      expect(task.url.startsWith('https://huggingface.co/'), task.id).toBe(true);
    }
    const { issues, companionPaths } = resolveCompanions(mossQ4().meta, modelsDir, modelsDir);
    expect(issues).toEqual([]);
    expect(companionPaths.tokenizer).toBe(path.join(modelsDir, 'tokenizer_qwen3.5.json'));
  });

  it('does not download a companion already on disk (a FLUX.2 VAE under its other name counts)', async () => {
    writeFileSync(path.join(modelsDir, 'flux2_ae.safetensors'), 'x');
    writeFileSync(path.join(modelsDir, 'Qwen3.5-9B-Q4_K_M.gguf'), 'x');

    await downloadProfileModel('moss-image-sft-q8');

    expect(names()).toEqual(['MOSS-Image-SFT-Q8_0.gguf', 'tokenizer_qwen3.5.json']);
  });

  it('a companion that stops halfway leaves the model needing that file, and a retry fetches only it', async () => {
    h.enqueueDownload.mockImplementation(engineThatFinishes('Qwen3.5-9B-Q4_K_M.gguf'));
    await downloadProfileModel('moss-image-sft-q4');

    const after = resolveCompanions(mossQ4().meta, modelsDir, modelsDir);
    expect(after.issues.map((i) => i.kind)).toEqual(['llm']);

    // "Download files" on the row: only the missing encoder is fetched.
    h.enqueueDownload.mockClear();
    h.enqueueDownload.mockImplementation(engineThatFinishes());
    h.getLastScan.mockReturnValue({ installed: [{ id: 'moss-image-sft-q4', meta: mossQ4().meta }] });
    await downloadModelCompanions('moss-image-sft-q4');

    expect(names()).toEqual(['Qwen3.5-9B-Q4_K_M.gguf']);
    expect(resolveCompanions(mossQ4().meta, modelsDir, modelsDir).issues).toEqual([]);
  });

  it('a model download that stops halfway fails the click and fetches no companion', async () => {
    h.enqueueDownload.mockImplementation(engineThatFinishes('MOSS-Image-SFT-Q4_0.gguf'));

    await expect(downloadProfileModel('moss-image-sft-q4')).rejects.toThrow('socket hang up');
    expect(names()).toEqual(['MOSS-Image-SFT-Q4_0.gguf']);
  });
});
