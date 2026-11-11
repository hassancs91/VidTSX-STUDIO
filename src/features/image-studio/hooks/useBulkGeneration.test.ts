import { afterEach, describe, expect, it, vi } from 'vitest';

// B1: a failed bulk prompt must carry a readable reason to its row, not a bare ✗.
// A tiny stand-in for React's hook runtime (Node env, no DOM): state setters
// write through to their slot, `rerender` reads the hook's current state.
const runtime = vi.hoisted(() => {
  let slots: unknown[] = [];
  let cursor = 0;
  const next = <T,>(init: () => T): { index: number; value: T } => {
    const index = cursor;
    cursor += 1;
    if (!(index in slots)) slots[index] = init();
    return { index, value: slots[index] as T };
  };
  return {
    reset: () => { slots = []; cursor = 0; },
    rewind: () => { cursor = 0; },
    fakeReact: {
      useState<T>(initial: T | (() => T)): [T, (n: T | ((p: T) => T)) => void] {
        const { index, value } = next<T>(() => (typeof initial === 'function' ? (initial as () => T)() : initial));
        const set = (n: T | ((p: T) => T)) => {
          slots[index] = typeof n === 'function' ? (n as (p: T) => T)(slots[index] as T) : n;
        };
        return [value, set];
      },
      useRef<T>(initial: T): { current: T } {
        return next(() => ({ current: initial })).value;
      },
      useCallback<T>(fn: T): T {
        return fn;
      },
    },
  };
});

vi.mock('react', async (importOriginal) => ({
  ...(await importOriginal<Record<string, unknown>>()),
  ...runtime.fakeReact,
}));

import { useBulkGeneration } from './useBulkGeneration';
import type { BulkSettings } from './useBulkGeneration';

const SETTINGS: BulkSettings = { model: 'sdxl-lightning', numImages: 1, aspectRatio: '1:1', referenceImages: ['ref-1'] };

function render(imageGenerate: () => Promise<unknown>) {
  vi.stubGlobal('window', { api: { imageGenerate: vi.fn(imageGenerate), imageStudioSave: vi.fn() } });
  runtime.reset();
  const props = { onImageSaved: vi.fn(), settings: SETTINGS, prompts: ['a red teapot'], concurrency: 1 };
  const result = useBulkGeneration(props);
  const read = () => {
    runtime.rewind();
    return useBulkGeneration(props);
  };
  return { result, read };
}

async function failedJob(imageGenerate: () => Promise<unknown>) {
  const { result, read } = render(imageGenerate);
  await result.start();
  await vi.waitFor(() => expect(read().jobs[0].status).toBe('error'));
  return read().jobs[0];
}

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('useBulkGeneration — failure reason (B1)', () => {
  it('keeps the provider refusal as the row reason (short + full)', async () => {
    const reason = 'Reference-image generation is not supported by local models yet — use a cloud provider.';
    const job = await failedJob(async () => ({ success: false, error: reason }));
    expect(job.error?.full).toBe(reason);
    expect(job.error?.short).toContain('not supported by local models');
    expect(job.error?.short.length).toBeLessThanOrEqual(90);
  });

  it('shortens a long thrown error and keeps the whole text for hover/expand', async () => {
    const long = `sd-cli exited with code 1. ${'ggml_cuda allocation failed '.repeat(8)}`;
    const job = await failedJob(async () => {
      throw new Error(long);
    });
    expect(job.error?.short).toBe('sd-cli exited with code 1.');
    expect(job.error?.full).toContain('ggml_cuda allocation failed');
    expect(job.error?.full.length).toBeGreaterThan(90);
  });

  it('never shows a local path or a key in the reason', async () => {
    const job = await failedJob(async () => ({
      success: false,
      error: 'Out of memory loading C:\\Users\\bob\\AppData\\Roaming\\VidTSX\\models\\sdxl-q8.gguf (Authorization: Bearer sk-ant-api03-abcDEF1234567890xyz)',
    }));
    const text = `${job.error?.short} ${job.error?.full}`;
    expect(text).not.toContain('C:\\Users');
    expect(text).not.toContain('bob');
    expect(text).not.toContain('sk-ant-api03');
    expect(job.error?.full).toContain('sdxl-q8.gguf');
  });

  it('falls back to a plain sentence when the provider gives no reason', async () => {
    const job = await failedJob(async () => ({ success: false }));
    expect(job.error).toEqual({ short: 'Generation failed', full: 'Generation failed' });
  });
});
