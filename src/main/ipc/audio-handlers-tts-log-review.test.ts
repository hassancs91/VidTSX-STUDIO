// T92 (review T05, worker 18): the T86 "Text-to-speech failed" line passes its context object as
// logEngine's `error` argument (error(message, error?, context?)), so the log on the Vagon VM read
// {"message":"Text-to-speech failed","error":{"name":"Error","message":"[object Object]"}} —
// no model id, no engine detail.
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { IpcMainInvokeEvent } from 'electron';

const h = vi.hoisted(() => ({ generateSpeech: vi.fn(), error: vi.fn() }));

vi.mock('electron', () => ({ app: { getPath: () => 'X:/temp' } }));
vi.mock('../utils/paths', () => ({ getRemotionBinariesDir: () => 'X:/bin' }));
vi.mock('../../audio-engine', () => ({
  audioEngine: { generateSpeech: h.generateSpeech, getActiveTtsModelId: () => 'sherpa-tts-vits-ljs-en' },
}));
vi.mock('../services/audio-models', () => ({
  setAiModelsFolderPath: vi.fn(),
  getAudioModelsDir: () => 'X:/models/audio',
  getModelDir: () => 'X:/models/audio/x',
  isModelDownloaded: () => false,
  getDownloadedModelIds: () => [],
  deleteModel: vi.fn(),
  audioModelsService: {},
}));
vi.mock('../services/download-manager', () => ({ enqueueDownload: vi.fn() }));
vi.mock('../services/settings', () => ({ getAudioSettings: vi.fn(), saveAudioSettings: vi.fn() }));
vi.mock('../services/licence-acks', () => ({ getAcceptedLicenceIds: vi.fn() }));
vi.mock('../../logging/log-engine', () => ({
  logEngine: { createLogger: () => ({ info: vi.fn(), warn: vi.fn(), error: h.error, debug: vi.fn() }) },
}));

import { handleAudioTtsGenerate } from './audio-handlers';

const event = {} as IpcMainInvokeEvent;
beforeEach(() => vi.clearAllMocks());

describe('Text-to-speech failure log line (T92)', () => {
  it.fails('passes the engine error as the error argument and the model id as context', async () => {
    const boom = new Error('onnxruntime error 6');
    h.generateSpeech.mockImplementation(() => { throw boom; });
    await handleAudioTtsGenerate(event, { text: 'hello' });
    const [message, error, context] = h.error.mock.calls[0];
    expect(message).toBe('Text-to-speech failed');
    expect(error).toBe(boom);
    expect(context).toMatchObject({ modelId: 'sherpa-tts-vits-ljs-en' });
  });
});
