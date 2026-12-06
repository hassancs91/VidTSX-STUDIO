// T86: text-to-speech failures reach the screen as plain messages and the log
// keeps the detail; text the voice can't read is logged at warn.
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { IpcMainInvokeEvent } from 'electron';

const h = vi.hoisted(() => ({ generateSpeech: vi.fn(), loadTtsModel: vi.fn(), loadSttModel: vi.fn(), warn: vi.fn(), error: vi.fn(), downloaded: false }));

vi.mock('electron', () => ({ app: { getPath: () => 'X:/temp' } }));
vi.mock('../utils/paths', () => ({ getRemotionBinariesDir: () => 'X:/bin' }));
vi.mock('../../audio-engine', () => ({
  audioEngine: {
    generateSpeech: h.generateSpeech,
    loadTtsModel: h.loadTtsModel,
    loadSttModel: h.loadSttModel,
    getActiveTtsModelId: () => 'sherpa-tts-vits-ljs-en',
  },
}));
vi.mock('../services/audio-models', () => ({
  setAiModelsFolderPath: vi.fn(),
  getAudioModelsDir: () => 'X:/models/audio',
  getModelDir: () => 'X:/models/audio/x',
  isModelDownloaded: () => h.downloaded,
  getDownloadedModelIds: () => [],
  deleteModel: vi.fn(),
  audioModelsService: {},
}));
vi.mock('../services/download-manager', () => ({ enqueueDownload: vi.fn() }));
vi.mock('../services/settings', () => ({ getAudioSettings: vi.fn(), saveAudioSettings: vi.fn() }));
vi.mock('../services/licence-acks', () => ({ getAcceptedLicenceIds: vi.fn() }));
vi.mock('../../logging/log-engine', () => ({
  logEngine: { createLogger: () => ({ info: vi.fn(), warn: h.warn, error: h.error, debug: vi.fn() }) },
}));

import { TtsTextError, UNSAYABLE_TEXT_MESSAGE } from '../../audio-engine/tts-text-guard';
import { handleAudioSttLoadModel, handleAudioTtsGenerate, handleAudioTtsLoadModel } from './audio-handlers';

const event = {} as IpcMainInvokeEvent;

beforeEach(() => {
  vi.clearAllMocks();
  h.downloaded = false;
});

describe('handleAudioTtsGenerate', () => {
  it('answers the audio for text the voice can read', async () => {
    h.generateSpeech.mockReturnValue({ audioBuffer: Buffer.from('RIFF'), sampleRate: 22050, durationSeconds: 1 });
    const res = await handleAudioTtsGenerate(event, { text: 'hello' });
    expect(res).toMatchObject({ success: true, sampleRate: 22050, audioBase64: Buffer.from('RIFF').toString('base64') });
  });

  it('refuses unsayable text with the plain message and logs it at warn', async () => {
    h.generateSpeech.mockImplementation(() => {
      throw new TtsTextError('unsayable-text', UNSAYABLE_TEXT_MESSAGE);
    });
    const res = await handleAudioTtsGenerate(event, { text: 'مرحبا' });
    expect(res).toEqual({ success: false, error: UNSAYABLE_TEXT_MESSAGE });
    expect(h.warn).toHaveBeenCalledWith('Text-to-speech refused', expect.objectContaining({ code: 'unsayable-text' }));
  });

  it('an engine failure shows a plain message and logs the raw one at error', async () => {
    h.generateSpeech.mockImplementation(() => {
      throw new Error('C:\\models\\tts\\vits.onnx: onnxruntime error 6');
    });
    const res = await handleAudioTtsGenerate(event, { text: 'hello' });
    expect(res.success).toBe(false);
    expect(res.error).toBe('Speech generation failed. Try again, or pick another voice.');
    // T92: logEngine's error(message, error?, context?) — the error itself, then the model id as context
    const [message, error, context] = h.error.mock.calls[0];
    expect(message).toBe('Text-to-speech failed');
    expect((error as Error).message).toBe('C:\\models\\tts\\vits.onnx: onnxruntime error 6');
    expect(context).toEqual({ modelId: 'sherpa-tts-vits-ljs-en' });
  });
});

// T88: a voice-model load is checked before the engine touches the loaded model.
describe('voice-model loads (T88)', () => {
  it('a model that is not downloaded answers a plain message, is logged, and keeps the loaded model', async () => {
    const res = await handleAudioTtsLoadModel(event, { modelId: 'sherpa-tts-vits-vctk-en' });
    expect(res).toEqual({ success: false, error: "This model isn't downloaded yet. Download it first." });
    expect(h.loadTtsModel).not.toHaveBeenCalled();
    expect(h.warn).toHaveBeenCalledWith('Refused voice model load: not downloaded', { modelId: 'sherpa-tts-vits-vctk-en' });
  });

  it('an unknown speech-to-text model is refused before the engine is called', async () => {
    const res = await handleAudioSttLoadModel(event, { modelId: '../../etc' });
    expect(res).toEqual({ success: false, error: 'Unknown model. Pick a model from the list.' });
    expect(h.loadSttModel).not.toHaveBeenCalled();
  });
});

// T92: packaged builds leave sherpa-onnx out; a good downloaded voice must not be called broken.
describe('voice loads without the voice engine (T92)', () => {
  const ENGINE_MISSING = "Local voice models aren't available in this version of VidTSX. Your downloaded files are fine: keep them.";

  it('a downloaded voice answers "not available in this version", never delete-and-download', async () => {
    h.downloaded = true;
    h.loadTtsModel.mockImplementation(() => {
      throw new Error('sherpa-onnx-node is not available');
    });
    const res = await handleAudioTtsLoadModel(event, { modelId: 'sherpa-tts-vits-ljs-en' });
    expect(res).toEqual({ success: false, error: ENGINE_MISSING });
    expect(res.error).not.toMatch(/delete/i);
    expect(h.warn).toHaveBeenCalledWith('Voice model load failed', { modelId: 'sherpa-tts-vits-ljs-en', error: 'sherpa-onnx-node is not available' });
  });

  it('the same for a speech-to-text model', async () => {
    h.downloaded = true;
    h.loadSttModel.mockImplementation(() => {
      throw new Error('sherpa-onnx-node is not available');
    });
    const res = await handleAudioSttLoadModel(event, { modelId: 'sherpa-stt-whisper-tiny-en' });
    expect(res).toEqual({ success: false, error: ENGINE_MISSING });
  });

  it('a damaged voice file still gets the delete-and-download advice', async () => {
    h.downloaded = true;
    h.loadTtsModel.mockImplementation(() => {
      throw new Error('Load model from C:/m/vits.onnx failed: Protobuf parsing failed.');
    });
    const res = await handleAudioTtsLoadModel(event, { modelId: 'sherpa-tts-vits-ljs-en' });
    expect(res.error).toContain('delete it and download it again');
  });
});
