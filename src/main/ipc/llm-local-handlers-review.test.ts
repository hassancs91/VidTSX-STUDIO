// Review T05 (worker 16, GPU machine 2026-12-06) -> fix task T88.
// In the real app on the Vagon T4 a truncated GGUF answered "Failed to load model",
// a missing one "Model file not found: C:\...\gemma-3-1b-it-Q8_0.gguf", and the log
// had no line for either (nor for the load or the chat that worked). Fixed by T88.
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { IpcMainInvokeEvent } from 'electron';

const h = vi.hoisted(() => ({
  loadModel: vi.fn(),
  downloaded: true,
  info: vi.fn(),
  warn: vi.fn(),
  error: vi.fn(),
}));

vi.mock('../../llm-engine', () => ({ llmLocalEngine: { loadModel: h.loadModel } }));
vi.mock('../services/llm-local-models', () => ({
  isModelDownloaded: () => h.downloaded,
  downloadLlmModel: vi.fn(),
  deleteLlmModel: vi.fn(),
  getModelFilePath: () => 'C:\\Users\\someone\\AppData\\Roaming\\VidTSX Studio\\ai-models\\llm\\model.gguf',
}));
vi.mock('../services/settings', () => ({ getLocalLlmSettings: vi.fn(), saveLocalLlmSettings: vi.fn() }));
vi.mock('../services/ai-usage', () => ({ aiUsageService: {} }));
vi.mock('../../logging/log-engine', () => ({
  logEngine: { createLogger: () => ({ debug: vi.fn(), info: h.info, warn: h.warn, error: h.error }) },
}));

import { handleLocalLlmLoadModel } from './llm-local-handlers';

const event = {} as IpcMainInvokeEvent;

beforeEach(() => {
  vi.clearAllMocks();
  h.downloaded = true;
});

describe('handleLocalLlmLoadModel failures (review T05 -> T88)', () => {
  // Fixed by T88.
  it('a failed load is logged with the model id and the engine detail', async () => {
    h.loadModel.mockRejectedValue(new Error('Failed to load model'));
    await handleLocalLlmLoadModel(event, { modelId: 'qwen2.5-0.5b-q8' });
    const calls = [...h.warn.mock.calls, ...h.error.mock.calls];
    expect(calls).toHaveLength(1);
    expect(JSON.stringify(calls[0])).toContain('qwen2.5-0.5b-q8');
    expect(JSON.stringify(calls[0])).toContain('Failed to load model');
  });

  it('the answer is a plain message without a file path', async () => {
    h.loadModel.mockRejectedValue(new Error('Model file not found: C:\\Users\\someone\\x\\model.gguf'));
    const res = await handleLocalLlmLoadModel(event, { modelId: 'gemma-3-1b-q8' });
    expect(res.success).toBe(false);
    expect(res.error).not.toMatch(/[A-Za-z]:\\/);
  });

  it('a model that is not downloaded is refused before the engine is touched (the loaded model stays)', async () => {
    h.downloaded = false;
    const res = await handleLocalLlmLoadModel(event, { modelId: 'gemma-3-1b-q8' });
    expect(res).toEqual({ success: false, error: "This model isn't downloaded yet. Download it first." });
    expect(h.loadModel).not.toHaveBeenCalled();
    expect(JSON.stringify(h.warn.mock.calls[0])).toContain('gemma-3-1b-q8');
  });

  it('a bad model id is refused with a plain message', async () => {
    const res = await handleLocalLlmLoadModel(event, { modelId: 42 as unknown as string });
    expect(res.success).toBe(false);
    expect(h.loadModel).not.toHaveBeenCalled();
  });

  it('a good load is logged at info and answers success', async () => {
    h.loadModel.mockResolvedValue(undefined);
    const res = await handleLocalLlmLoadModel(event, { modelId: 'qwen2.5-0.5b-q8' });
    expect(res).toEqual({ success: true });
    expect(h.info).toHaveBeenCalledWith('Local LLM model loaded', { modelId: 'qwen2.5-0.5b-q8' });
  });
});

// T92: packaged builds leave node-llama-cpp out; a good downloaded model must not be called broken.
describe('a local LLM load without the engine (T92)', () => {
  it('answers "not available in this version", never delete-and-download', async () => {
    h.loadModel.mockRejectedValue(new Error('node-llama-cpp is not available'));
    const res = await handleLocalLlmLoadModel(event, { modelId: 'gemma-3-1b-it-q8' });
    expect(res).toEqual({
      success: false,
      error: "Local language models aren't available in this version of VidTSX. Your downloaded files are fine: keep them.",
    });
  });
});
