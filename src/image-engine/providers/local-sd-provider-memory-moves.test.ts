import { beforeEach, describe, expect, it, vi } from 'vitest';

// X60: the local provider names the memory-saving moves its request preparer
// (the main process's preflight) switched on, so `imageGenerate` can answer them.
const engine = vi.hoisted(() => ({
  enqueueAwait: vi.fn(),
  cancel: vi.fn(),
}));

vi.mock('electron', () => ({ app: { getPath: () => '/tmp' } }));
vi.mock('../../local-image-engine', () => ({
  FAMILY_PARAM_SCHEMAS: {},
  imageLocalEngine: {
    isSdCliAvailable: () => true,
    tryResolve: () => null,
    enqueueAwait: engine.enqueueAwait,
    cancel: engine.cancel,
  },
}));

import { LocalSdImageProvider, type SdRequestPreparer } from './local-sd-provider';
import type { ImageGenerationRequest } from '../types';

const REQUEST: ImageGenerationRequest = { operation: 'text-to-image', prompt: 'a cat', model: 'm1' };

function providerWith(prepare?: SdRequestPreparer): LocalSdImageProvider {
  const provider = new LocalSdImageProvider('local', { prepare });
  vi.spyOn(provider, 'getSupportedModels').mockReturnValue([]);
  return provider;
}

describe('LocalSdImageProvider — the memory-saving moves of a run', () => {
  beforeEach(() => {
    engine.enqueueAwait.mockReset();
    engine.enqueueAwait.mockImplementation(() => ({
      requestId: 'r1',
      promise: Promise.resolve({ imageBase64: 'AAAA', width: 64, height: 64 }),
    }));
  });

  it('names what the preparer switched on', async () => {
    const provider = providerWith(async (request) => ({ ...request, clipOnCpu: true, vaeOnCpu: true }));
    const response = await provider.generate(REQUEST);
    expect(response.autoMemoryMoves).toEqual(['text-encoder-cpu', 'vae-cpu']);
    expect(engine.enqueueAwait.mock.calls[0][0]).toMatchObject({ clipOnCpu: true, vaeOnCpu: true });
  });

  it('lists a move once for a run of several images', async () => {
    const provider = providerWith(async (request) => ({ ...request, offloadToCpu: true }));
    const response = await provider.generate({ ...REQUEST, numImages: 3 });
    expect(response.images).toHaveLength(3);
    expect(response.autoMemoryMoves).toEqual(['offload']);
  });

  it('carries no field when the preparer changed nothing', async () => {
    const response = await providerWith(async (request) => request).generate(REQUEST);
    expect(response.images).toHaveLength(1);
    expect('autoMemoryMoves' in response).toBe(false);
  });

  it('carries no field without a preparer', async () => {
    const response = await providerWith().generate(REQUEST);
    expect('autoMemoryMoves' in response).toBe(false);
  });
});
