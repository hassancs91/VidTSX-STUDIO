import * as os from 'os';
import * as path from 'path';
import { describe, expect, it, vi } from 'vitest';
import type { SdGenerationRequest } from '../../local-image-engine/types';

const LORA_DIR = path.join(os.tmpdir(), 'vidtsx-models', 'image', 'loras', 'flux1');
const WITH_LORAS = { loras: { dir: LORA_DIR, uses: [{ name: 'turbo-4step' }] } };
const NO_LORAS = {};

vi.mock('../../local-image-engine', () => ({
  imageLocalEngine: {
    getActiveModelId: () => 'with-loras',
    tryResolve: (id: string) => (id === 'with-loras' ? WITH_LORAS : id === 'no-loras' ? NO_LORAS : null),
  },
}));

vi.mock('./sdimage-library', () => ({
  getLastScan: () => ({ installed: [] }),
  scanImageLibrary: async () => ({ installed: [] }),
}));

vi.mock('./system-info', () => ({
  getPreflightHardware: async () => ({ vramGB: 8, ramGB: 32 }),
}));

const { applySdGenerationPreflight } = await import('./sdimage-preflight');

const REQ: SdGenerationRequest = { operation: 'txt2img', prompt: 'a cat', modelId: 'with-loras' };

describe('applySdGenerationPreflight: LoRAs (E4)', () => {
  it('keeps loraPath and loraMultiplier on the request it hands to the queue', async () => {
    const own = { ...REQ, loraPath: path.join(LORA_DIR, 'detail.safetensors'), loraMultiplier: 0.8 };
    const { request } = await applySdGenerationPreflight(own);
    expect(request.loraPath).toBe(own.loraPath);
    expect(request.loraMultiplier).toBe(0.8);
  });

  it('refuses a request LoRA outside the model LoRA folder before anything is queued', async () => {
    const other = { ...REQ, loraPath: path.join(os.tmpdir(), 'elsewhere', 'detail.safetensors') };
    await expect(applySdGenerationPreflight(other)).rejects.toThrow(/one folder/);
  });

  it('refuses a LoRA file name the prompt tag cannot carry', async () => {
    const bad = { ...REQ, loraPath: path.join(LORA_DIR, 'bad<name>.safetensors') };
    await expect(applySdGenerationPreflight(bad)).rejects.toThrow(/Rename the file/);
  });

  it('a model without LoRAs of its own takes a request LoRA from any folder', async () => {
    const free = {
      ...REQ,
      modelId: 'no-loras',
      loraPath: path.join(os.tmpdir(), 'elsewhere', 'detail.safetensors'),
    };
    const { request } = await applySdGenerationPreflight(free);
    expect(request.loraPath).toBe(free.loraPath);
  });

  it('a model that does not resolve passes through (the engine reports it)', async () => {
    const unknown = { ...REQ, modelId: 'not-installed', loraPath: path.join(os.tmpdir(), 'x', 'a.safetensors') };
    const { request } = await applySdGenerationPreflight(unknown);
    expect(request).toBe(unknown);
  });
});
