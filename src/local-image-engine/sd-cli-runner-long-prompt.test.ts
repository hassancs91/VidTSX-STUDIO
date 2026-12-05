/**
 * Review T05 finding (task T76): a prompt longer than Windows' command line
 * allows (32,767 characters) makes `spawn` throw synchronously, inside the
 * Promise executor of `runSdCli`. The raw Node error "spawn ENAMETOOLONG" then
 * travels unchanged to the Image Studio (handleImageGenerate returns
 * `err.message`). Nothing in the main process caps the prompt's size first.
 *
 * Expected: the run fails with a plain message the user can act on (a typed
 * SdCliError, or a refusal before the engine starts), never a raw Node error.
 */
import { describe, expect, it } from 'vitest';
import { runSdCli } from './sd-cli-runner';
import type { ResolvedSdModel } from './types';

const MOSS: ResolvedSdModel = {
  modelId: 'moss-image-sft-q4',
  modelFilePath: 'D:\\models\\MOSS-Image-SFT-Q4_0.gguf',
  family: 'moss',
  defaults: { width: 1024, height: 1024, steps: 50, cfgScale: 3, sampler: 'euler' },
  capabilities: { txt2img: true, img2img: false, reference: false },
  useDiffusionModelFlag: true,
  companionPaths: {},
};

async function runWithPrompt(prompt: string): Promise<unknown> {
  try {
    await runSdCli({
      // Any real executable: the spawn fails on the argument length before it runs.
      sdCliBinaryPath: process.execPath,
      resolved: MOSS,
      request: { operation: 'txt2img', prompt },
      outputPath: 'D:\\nowhere\\out.png',
      requestId: 'r1',
      onProgress: () => {},
    });
    return null;
  } catch (err) {
    return err;
  }
}

describe('sd-cli runner: an over-long prompt (T76)', () => {
  it.fails.runIf(process.platform === 'win32')(
    'fails with a plain message, not the raw "spawn ENAMETOOLONG"',
    async () => {
      const err = await runWithPrompt('a red lighthouse on a rocky coast, '.repeat(1200)); // ~42,000 chars
      expect(err).toBeInstanceOf(Error);
      const message = (err as Error).message;
      expect(message).not.toMatch(/ENAMETOOLONG|spawn/i);
      expect(message).toMatch(/prompt/i);
    },
  );
});
