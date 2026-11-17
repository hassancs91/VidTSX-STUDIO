// Local LLM handlers × licences (release 2.0, L1 / L2): the model list carries
// each catalogue model's licence to the renderer, and a download the licence
// guard refuses answers the refusal as a typed error.
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { IpcMainInvokeEvent } from 'electron';

const h = vi.hoisted(() => ({
  getAvailableModels: vi.fn(),
  downloadLlmModel: vi.fn(),
}));

vi.mock('../../llm-engine', () => ({ llmLocalEngine: { getAvailableModels: h.getAvailableModels } }));
vi.mock('../services/llm-local-models', () => ({
  isModelDownloaded: () => false,
  downloadLlmModel: h.downloadLlmModel,
  deleteLlmModel: vi.fn(),
  getModelFilePath: vi.fn(),
}));
vi.mock('../services/settings', () => ({ getLocalLlmSettings: vi.fn(), saveLocalLlmSettings: vi.fn() }));
vi.mock('../services/ai-usage', () => ({ aiUsageService: {} }));

import { LICENCES } from '@shared/model-library/licences';
import { LLM_MODEL_CATALOG } from '../../llm-engine/model-registry';
import { handleLocalLlmModelDownload, handleLocalLlmModelsList } from './llm-local-handlers';

const event = {} as IpcMainInvokeEvent;

beforeEach(() => {
  vi.clearAllMocks();
  h.getAvailableModels.mockReturnValue(LLM_MODEL_CATALOG);
});

describe('handleLocalLlmModelsList — licence on every row', () => {
  it('carries the catalogue licence of each model', async () => {
    const { models } = await handleLocalLlmModelsList(event);
    expect(models).toHaveLength(LLM_MODEL_CATALOG.length);
    expect(models.map((m) => [m.id, m.licence])).toEqual(LLM_MODEL_CATALOG.map((m) => [m.id, m.licence]));
    expect(models.find((m) => m.id === 'qwen2.5-3b-q4km')?.licence).toEqual(LICENCES.qwenResearch);
    expect(models.find((m) => m.id === 'qwen2.5-7b-q4km')?.licence).toEqual(LICENCES.apache2);
  });
});

describe('handleLocalLlmModelDownload — a refused licence', () => {
  it('answers the refusal as the error and no success', async () => {
    const message = `Accept the licence "${LICENCES.qwenResearch.name}" before downloading this model.`;
    h.downloadLlmModel.mockRejectedValue(new Error(message));
    await expect(handleLocalLlmModelDownload(event, { modelId: 'qwen2.5-3b-q4km' })).resolves.toEqual({
      success: false,
      error: message,
    });
  });

  it('answers success when the download goes through', async () => {
    h.downloadLlmModel.mockResolvedValue('X:/models/file.gguf');
    await expect(handleLocalLlmModelDownload(event, { modelId: 'qwen2.5-7b-q4km' })).resolves.toEqual({ success: true });
  });
});
