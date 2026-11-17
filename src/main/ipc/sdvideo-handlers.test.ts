/**
 * Video download handlers: each wraps its service call and answers a typed
 * `{ success, error }` (never a thrown error across IPC).
 */
import type { IpcMainInvokeEvent } from 'electron';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { IPC } from '@shared/ipc/channels';

const h = vi.hoisted(() => ({
  downloadVideoProfileModel: vi.fn(),
  downloadVideoModelCompanions: vi.fn(),
}));

vi.mock('../services/sdvideo-download', () => ({
  downloadVideoProfileModel: h.downloadVideoProfileModel,
  downloadVideoModelCompanions: h.downloadVideoModelCompanions,
}));

import { handleSdVideoDownloadCompanions, handleSdVideoModelDownload } from './sdvideo-handlers';

const EVENT = {} as IpcMainInvokeEvent;

beforeEach(() => {
  vi.clearAllMocks();
  h.downloadVideoProfileModel.mockResolvedValue('X:/models/video/model.gguf');
  h.downloadVideoModelCompanions.mockResolvedValue(undefined);
});

describe('handleSdVideoDownloadCompanions (X29)', () => {
  it('has its own channel beside the model download', () => {
    expect(IPC.SDVIDEO_DOWNLOAD_COMPANIONS).toBe('sdvideo:download:companions');
    expect(IPC.SDVIDEO_DOWNLOAD_COMPANIONS).not.toBe(IPC.SDVIDEO_MODEL_DOWNLOAD);
  });

  it('asks the service for the companions of that model and answers success', async () => {
    const result = await handleSdVideoDownloadCompanions(EVENT, { modelId: 'wan21-t2v-1.3b-q4' });
    expect(result).toEqual({ success: true });
    expect(h.downloadVideoModelCompanions).toHaveBeenCalledTimes(1);
    expect(h.downloadVideoModelCompanions.mock.calls[0][0]).toBe('wan21-t2v-1.3b-q4');
    expect(h.downloadVideoProfileModel).not.toHaveBeenCalled();
  });

  it('answers the error message instead of throwing', async () => {
    h.downloadVideoModelCompanions.mockRejectedValue(new Error('Unknown video model: nope'));
    const result = await handleSdVideoDownloadCompanions(EVENT, { modelId: 'nope' });
    expect(result).toEqual({ success: false, error: 'Unknown video model: nope' });
  });

  it('answers a plain message when the thrown value is not an Error', async () => {
    h.downloadVideoModelCompanions.mockRejectedValue('boom');
    const result = await handleSdVideoDownloadCompanions(EVENT, { modelId: 'wan21-t2v-1.3b-q4' });
    expect(result).toEqual({ success: false, error: 'Download failed' });
  });
});

describe('handleSdVideoModelDownload (unchanged)', () => {
  it('still downloads the whole set', async () => {
    const result = await handleSdVideoModelDownload(EVENT, { modelId: 'wan21-t2v-1.3b-q4' });
    expect(result).toEqual({ success: true });
    expect(h.downloadVideoProfileModel).toHaveBeenCalledWith('wan21-t2v-1.3b-q4');
    expect(h.downloadVideoModelCompanions).not.toHaveBeenCalled();
  });
});
