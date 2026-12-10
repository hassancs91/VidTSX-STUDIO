import { beforeEach, describe, expect, it, vi } from 'vitest';

// T84: a failed local generation logs sd-cli's own output tail (the screen gets
// only the plain message), so a broken model file can be diagnosed from the log.
const engine = vi.hoisted(() => ({ enqueueAwait: vi.fn(), cancel: vi.fn() }));
const logged = vi.hoisted(() => ({ warn: vi.fn() }));

vi.mock('electron', () => ({ app: { getPath: () => '/tmp' } }));
vi.mock('../../logging/log-engine', () => ({
  logEngine: { createLogger: () => ({ info: vi.fn(), warn: logged.warn, error: vi.fn(), debug: vi.fn() }) },
}));
vi.mock('../../local-image-engine', () => ({
  FAMILY_PARAM_SCHEMAS: {},
  imageLocalEngine: {
    isSdCliAvailable: () => true,
    tryResolve: () => null,
    enqueueAwait: engine.enqueueAwait,
    cancel: engine.cancel,
  },
}));

import { LocalSdImageProvider } from './local-sd-provider';
import { SdCliError, classifySdCliFailure } from '../../local-image-engine/sd-cli-failure';

const OUTPUT = "[E] failed to load tokenizer 'C:\\m\\tokenizer_qwen3.5.json': [json.exception.parse_error.101] parse error";

function provider(): LocalSdImageProvider {
  const p = new LocalSdImageProvider('local');
  vi.spyOn(p, 'getSupportedModels').mockReturnValue([]);
  return p;
}

describe('LocalSdImageProvider — failure log', () => {
  beforeEach(() => {
    logged.warn.mockReset();
    engine.enqueueAwait.mockReset();
  });

  it('logs the sd-cli output tail and shows only the plain message', async () => {
    const err = new SdCliError(classifySdCliFailure(1, OUTPUT), OUTPUT);
    engine.enqueueAwait.mockReturnValue({ requestId: 'r1', promise: Promise.reject(err) });
    await expect(provider().generate({ operation: 'text-to-image', prompt: 'a cat', model: 'moss' })).rejects.toThrow(
      /tokenizer file "tokenizer_qwen3\.5\.json"/,
    );
    const fields = logged.warn.mock.calls[0][1] as Record<string, unknown>;
    expect(fields.code).toBe('corrupt-model');
    expect(String(fields.outputTail)).toContain('json.exception.parse_error.101');
    expect(String(fields.error)).not.toContain('json.exception');
  });

  it('a non-sd-cli failure logs without an output tail', async () => {
    engine.enqueueAwait.mockReturnValue({ requestId: 'r1', promise: Promise.reject(new Error('boom')) });
    await expect(provider().generate({ operation: 'text-to-image', prompt: 'x', model: 'm' })).rejects.toThrow('boom');
    expect('outputTail' in (logged.warn.mock.calls[0][1] as object)).toBe(false);
  });
});
