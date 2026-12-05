/** T76: the image IPC entry refuses a bad prompt before any engine starts. */
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { IpcMainInvokeEvent } from 'electron';

const generate = vi.fn();
const generateWith = vi.fn();
vi.mock('electron', () => ({}));
vi.mock('../../logging/log-engine', () => ({
  logEngine: { createLogger: () => ({ debug: vi.fn(), info: vi.fn(), warn: vi.fn(), error: vi.fn() }) },
}));
vi.mock('../../image-engine', () => ({
  imageEngine: { generate, generateWith, getActiveProvider: () => 'local-sd' },
  IMAGE_PROVIDER_PRESETS: [],
}));
vi.mock('../services/settings', () => ({}));
vi.mock('../services/provider-models', () => ({}));
vi.mock('../services/image-model-params', () => ({}));
vi.mock('../../shared/presets/provider-model-defaults', () => ({ getDefaultImageModelPriceUsd: () => 0 }));
vi.mock('../services/image-init', () => ({
  initImageEngine: vi.fn(),
  CODEX_CLI_IMAGE_PROVIDER_ID: 'codex',
  GEMINI_CLI_IMAGE_PROVIDER_ID: 'gemini',
  INSTANCE_IMAGE_PROVIDER_IDS: [],
}));
vi.mock('../services/agy-cli', () => ({ agyCliService: {} }));
vi.mock('../services/codex-cli', () => ({ codexCliService: {} }));
vi.mock('../services/ai-usage', () => ({ aiUsageService: { appendEntry: vi.fn(async () => {}) } }));

const { handleImageGenerate } = await import('./image-handlers');
const event = {} as IpcMainInvokeEvent;

describe('handleImageGenerate prompt checks (T76)', () => {
  beforeEach(() => {
    generate.mockReset();
    generate.mockResolvedValue({ images: [{ base64: 'AA==' }], model: 'm', durationMs: 1 });
  });

  it('passes a normal prompt on to the engine', async () => {
    const res = await handleImageGenerate(event, { operation: 'text-to-image', prompt: 'a red lighthouse' });
    expect(res.success).toBe(true);
    expect(generate).toHaveBeenCalledTimes(1);
  });

  it('refuses an over-long prompt before the engine starts', async () => {
    const res = await handleImageGenerate(event, {
      operation: 'text-to-image',
      prompt: 'a red lighthouse on a rocky coast, '.repeat(1200),
    });
    expect(res.success).toBe(false);
    expect(res.error).toMatch(/prompt is too long/i);
    expect(generate).not.toHaveBeenCalled();
  });

  it('refuses an over-long negative prompt', async () => {
    const res = await handleImageGenerate(event, {
      operation: 'text-to-image',
      prompt: 'ok',
      params: { negativePrompt: 'n'.repeat(20_000) },
    });
    expect(res.success).toBe(false);
    expect(res.error).toMatch(/negative prompt is too long/i);
    expect(generate).not.toHaveBeenCalled();
  });
});
