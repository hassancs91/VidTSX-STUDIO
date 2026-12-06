// Review T05 (worker 16, GPU machine 2026-12-06) -> fix task T88.
// In the real app on the Vagon T4 a truncated GGUF answered "Failed to load model",
// a missing one "Model file not found: C:\...\gemma-3-1b-it-Q8_0.gguf", and the log
// had no line for either (nor for the load or the chat that worked).
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { IpcMainInvokeEvent } from 'electron';

const h = vi.hoisted(() => ({
  loadModel: vi.fn(),
  warn: vi.fn(),
  error: vi.fn(),
}));

vi.mock('../../llm-engine', () => ({ llmLocalEngine: { loadModel: h.loadModel } }));
vi.mock('../services/llm-local-models', () => ({
  isModelDownloaded: () => true,
  downloadLlmModel: vi.fn(),
  deleteLlmModel: vi.fn(),
  getModelFilePath: () => 'C:\\Users\\someone\\AppData\\Roaming\\VidTSX Studio\\ai-models\\llm\\model.gguf',
}));
vi.mock('../services/settings', () => ({ getLocalLlmSettings: vi.fn(), saveLocalLlmSettings: vi.fn() }));
vi.mock('../services/ai-usage', () => ({ aiUsageService: {} }));
vi.mock('../../logging/log-engine', () => ({
  logEngine: { createLogger: () => ({ debug: vi.fn(), info: vi.fn(), warn: h.warn, error: h.error }) },
}));

import { handleLocalLlmLoadModel } from './llm-local-handlers';

const event = {} as IpcMainInvokeEvent;

beforeEach(() => {
  vi.clearAllMocks();
});

describe('handleLocalLlmLoadModel failures (review T05 -> T88)', () => {
  // Expected failure until T88: nothing is logged today.
  it.fails('a failed load is logged with the model id and the engine detail', async () => {
    h.loadModel.mockRejectedValue(new Error('Failed to load model'));
    await handleLocalLlmLoadModel(event, { modelId: 'qwen2.5-0.5b-q8' });
    const calls = [...h.warn.mock.calls, ...h.error.mock.calls];
    expect(calls).toHaveLength(1);
    expect(JSON.stringify(calls[0])).toContain('qwen2.5-0.5b-q8');
    expect(JSON.stringify(calls[0])).toContain('Failed to load model');
  });

  // Expected failure until T88: the screen gets the engine's text, full path included.
  it.fails('the answer is a plain message without a file path', async () => {
    h.loadModel.mockRejectedValue(new Error('Model file not found: C:\\Users\\someone\\x\\model.gguf'));
    const res = await handleLocalLlmLoadModel(event, { modelId: 'gemma-3-1b-q8' });
    expect(res.success).toBe(false);
    expect(res.error).not.toMatch(/[A-Za-z]:\\/);
  });

  it('today the engine text is passed through and nothing is logged (the failures are for the right reason)', async () => {
    h.loadModel.mockRejectedValue(new Error('Model file not found: C:\\Users\\someone\\x\\model.gguf'));
    const res = await handleLocalLlmLoadModel(event, { modelId: 'gemma-3-1b-q8' });
    expect(res.error).toBe('Model file not found: C:\\Users\\someone\\x\\model.gguf');
    expect(h.warn).not.toHaveBeenCalled();
    expect(h.error).not.toHaveBeenCalled();
  });
});
