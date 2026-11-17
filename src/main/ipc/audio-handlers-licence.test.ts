// Audio model list and download × licences (release 2.0, L1): a list row carries the
// licence fields, and the download stops before any network work until every licence
// of the entry was accepted.
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { IpcMainInvokeEvent } from 'electron';

const h = vi.hoisted(() => ({
  enqueueDownload: vi.fn(),
  getAcceptedLicenceIds: vi.fn(),
}));

vi.mock('electron', () => ({ app: { getPath: () => 'X:/temp' } }));
vi.mock('../utils/paths', () => ({ getRemotionBinariesDir: () => 'X:/bin' }));
vi.mock('../../audio-engine', async () => {
  const { AUDIO_MODEL_CATALOG } = await import('../../audio-engine/model-registry');
  return {
    audioEngine: {
      getAvailableModels: (type?: 'stt' | 'tts') => AUDIO_MODEL_CATALOG.filter((m) => !type || m.type === type),
    },
  };
});
vi.mock('../services/audio-models', () => ({
  setAiModelsFolderPath: vi.fn(),
  getAudioModelsDir: () => 'X:/models/audio',
  getModelDir: () => 'X:/models/audio/x',
  isModelDownloaded: () => false,
  getDownloadedModelIds: () => [],
  deleteModel: vi.fn(),
  audioModelsService: {},
}));
vi.mock('../services/download-manager', () => ({ enqueueDownload: h.enqueueDownload }));
vi.mock('../services/settings', () => ({ getAudioSettings: vi.fn(), saveAudioSettings: vi.fn() }));
vi.mock('../services/licence-acks', () => ({ getAcceptedLicenceIds: h.getAcceptedLicenceIds }));
vi.mock('../../logging/log-engine', () => ({
  logEngine: { createLogger: () => ({ info: vi.fn(), warn: vi.fn(), error: vi.fn(), debug: vi.fn() }) },
}));

import { LICENCES } from '@shared/model-library/licences';
import { licenceRefusalMessage } from '../services/licence-guard';
import { handleAudioModelDownload, handleAudioModelsList } from './audio-handlers';

const event = { sender: { send: vi.fn() } } as unknown as IpcMainInvokeEvent;

beforeEach(() => {
  vi.clearAllMocks();
  h.getAcceptedLicenceIds.mockResolvedValue([]);
  h.enqueueDownload.mockResolvedValue(undefined);
});

describe('handleAudioModelsList — licence fields', () => {
  it('every row carries its licence, and the second licences only where the entry has some', async () => {
    const { models } = await handleAudioModelsList(event);
    expect(models).toHaveLength(28);
    expect(models.every((m) => m.licence !== undefined)).toBe(true);

    const kokoro = models.find((m) => m.id === 'sherpa-tts-kokoro-en-v0-19');
    expect(kokoro?.licence).toEqual(LICENCES.apache2);
    expect(kokoro?.companionLicences).toEqual([LICENCES.gpl3EspeakNg]);

    const ljs = models.find((m) => m.id === 'sherpa-tts-vits-ljs-en');
    expect(ljs?.licence).toEqual(LICENCES.mit);
    expect(ljs !== undefined && 'companionLicences' in ljs).toBe(false);
  });
});

describe('handleAudioModelDownload — licence guard', () => {
  it('refuses a voice whose archive brings espeak-ng data and starts nothing', async () => {
    const res = await handleAudioModelDownload(event, { modelId: 'sherpa-tts-kokoro-en-v0-19' });
    expect(res).toEqual({ success: false, error: licenceRefusalMessage(LICENCES.gpl3EspeakNg) });
    expect(h.enqueueDownload).not.toHaveBeenCalled();
  });

  it('refuses a non-commercial model the same way', async () => {
    const res = await handleAudioModelDownload(event, { modelId: 'sherpa-tts-piper-en-lessac-medium' });
    expect(res).toEqual({ success: false, error: licenceRefusalMessage(LICENCES.lessacBlizzard2013) });
    expect(h.enqueueDownload).not.toHaveBeenCalled();
  });

  it('downloads once every licence of the entry was accepted', async () => {
    h.getAcceptedLicenceIds.mockResolvedValue([LICENCES.gpl3EspeakNg.id]);
    const res = await handleAudioModelDownload(event, { modelId: 'sherpa-tts-kokoro-en-v0-19' });
    expect(res).toEqual({ success: true });
    expect(h.enqueueDownload).toHaveBeenCalledTimes(1);
  });

  it('downloads a permissive model with nothing accepted', async () => {
    const res = await handleAudioModelDownload(event, { modelId: 'sherpa-stt-whisper-tiny' });
    expect(res).toEqual({ success: true });
    expect(h.getAcceptedLicenceIds).not.toHaveBeenCalled();
  });
});
