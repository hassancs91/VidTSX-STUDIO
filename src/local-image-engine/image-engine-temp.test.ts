// RL-3: sd-cli's output file in the temp folder is a hand-off only. The
// engine returns the pixels as base64 and must leave nothing behind — after a
// good run and after a failed one.

import { describe, it, expect, vi, beforeAll, afterAll } from 'vitest';
import fs from 'fs/promises';
import os from 'os';
import path from 'path';

const state = vi.hoisted(() => ({ tmp: '', fail: false }));

vi.mock('electron', () => ({
  app: { getPath: () => state.tmp },
}));

vi.mock('./sd-cli-runner', () => ({
  isRunning: () => false,
  killActive: () => {},
  runSdCli: async (opts: { outputPath: string }) => {
    await fs.writeFile(opts.outputPath, Buffer.from('fake-png'));
    if (state.fail) throw new Error('sd-cli crashed');
    return { outputPath: opts.outputPath, seed: 7 };
  },
}));

import { ImageLocalEngine, type SdModelResolver } from './image-engine';

const resolver = {
  list: () => [],
  resolve: () => ({ defaults: { width: 512, height: 512 } }),
} as unknown as SdModelResolver;

async function tempFiles(): Promise<string[]> {
  try {
    return await fs.readdir(path.join(state.tmp, 'vidtsx-sdimage'));
  } catch {
    return [];
  }
}

describe('ImageLocalEngine temp output (RL-3)', () => {
  let engine: ImageLocalEngine;

  beforeAll(async () => {
    state.tmp = await fs.mkdtemp(path.join(os.tmpdir(), 'sdimage-temp-test-'));
    const fakeCli = path.join(state.tmp, 'sd-cli.exe');
    await fs.writeFile(fakeCli, '');
    engine = new ImageLocalEngine();
    engine.initialize(resolver, fakeCli);
  });

  afterAll(async () => {
    await fs.rm(state.tmp, { recursive: true, force: true });
  });

  it('returns the pixels and deletes the temp file', async () => {
    state.fail = false;
    const { promise } = engine.enqueueAwait({ prompt: 'an apple', modelId: 'm' } as never);
    const result = await promise;
    expect(Buffer.from(result.imageBase64, 'base64').toString()).toBe('fake-png');
    expect(result).not.toHaveProperty('outputPath');
    expect(await tempFiles()).toEqual([]);
  });

  it('deletes a half-written file when sd-cli fails', async () => {
    state.fail = true;
    const { promise } = engine.enqueueAwait({ prompt: 'an apple', modelId: 'm' } as never);
    await expect(promise).rejects.toThrow();
    expect(await tempFiles()).toEqual([]);
  });
});
