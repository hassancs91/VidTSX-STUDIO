// "Download missing files" × the licence guard (release 2.0, X74): the
// companions-only downloads of an installed image model and of a video model
// stop before any folder or network work when the model's licence, or a
// companion's, was not accepted, and go on once it was. An imported image
// model has no catalogue profile, so it has no licence and is never refused.
import { beforeEach, describe, expect, it, vi } from 'vitest';

const h = vi.hoisted(() => ({
  mkdir: vi.fn(),
  enqueueDownload: vi.fn(),
  getImageModelsDir: vi.fn(),
  getLastScan: vi.fn(),
  scanImageLibrary: vi.fn(),
  missingImageCompanionsFor: vi.fn(),
  videoProfileById: vi.fn(),
  missingVideoCompanionsFor: vi.fn(),
  getVideoModelsDir: vi.fn(),
  getAcceptedLicenceIds: vi.fn(),
}));

vi.mock('fs/promises', () => ({ default: { mkdir: h.mkdir } }));
vi.mock('./download-manager', () => ({ enqueueDownload: h.enqueueDownload }));
vi.mock('./sdimage-library', () => ({
  getImageModelsDir: h.getImageModelsDir,
  getLastScan: h.getLastScan,
  scanImageLibrary: h.scanImageLibrary,
}));
vi.mock('./sdimage-companions', () => ({ missingCompanionsFor: h.missingImageCompanionsFor }));
vi.mock('./sdvideo-library', () => ({
  videoProfileById: h.videoProfileById,
  missingCompanionsFor: h.missingVideoCompanionsFor,
  getVideoModelsDir: h.getVideoModelsDir,
}));
vi.mock('./licence-acks', () => ({ getAcceptedLicenceIds: h.getAcceptedLicenceIds }));

import type { ModelLicence } from '@shared/model-library/licence';
import { LICENCES } from '@shared/model-library/licences';
import { downloadModelCompanions } from './sdimage-download';
import { downloadVideoModelCompanions } from './sdvideo-download';

const VIDEO_ID = 'licence-test-model';

/** A catalogue-shaped video entry: its own licence plus a text encoder with one of its own. */
function videoProfile(licence?: ModelLicence, encoderLicence?: ModelLicence) {
  return {
    id: VIDEO_ID,
    name: 'Licence test model',
    fileName: 'licence-test.gguf',
    sourceUrl: 'https://example.invalid/model',
    downloadUrl: 'https://example.invalid/model/licence-test.gguf',
    sizeBytes: 1,
    ...(licence ? { licence } : {}),
    meta: {
      family: 'ltx',
      companions: [
        {
          kind: 'llm',
          fileNames: ['encoder.gguf'],
          sourceUrl: 'https://example.invalid/encoder',
          sizeLabel: '1 MB',
          ...(encoderLicence ? { licence: encoderLicence } : {}),
        },
      ],
    },
  };
}

/** Runs a download and answers the message of what it threw, '' when it threw nothing. */
async function messageThrownBy(download: () => Promise<void>): Promise<string> {
  try {
    await download();
    return '';
  } catch (err) {
    return err instanceof Error ? err.message : String(err);
  }
}

/** The image library holds one installed model with this id. */
function imageInstalled(id: string): void {
  h.getLastScan.mockReturnValue({ installed: [{ id, meta: {} }] });
}

beforeEach(() => {
  vi.clearAllMocks();
  h.getAcceptedLicenceIds.mockResolvedValue([]);
  h.getImageModelsDir.mockResolvedValue('X:/models/image');
  h.getVideoModelsDir.mockResolvedValue('X:/models/video');
  h.missingImageCompanionsFor.mockResolvedValue([]);
  h.missingVideoCompanionsFor.mockResolvedValue([]);
  h.enqueueDownload.mockResolvedValue(undefined);
  h.mkdir.mockResolvedValue(undefined);
  h.getLastScan.mockReturnValue({ installed: [] });
  h.videoProfileById.mockReturnValue(undefined);
});

describe('downloadModelCompanions (image) — licence guard (X74)', () => {
  it('refuses an installed catalogue model whose licence was not accepted and starts nothing', async () => {
    imageInstalled('flux-dev-q8');
    await expect(downloadModelCompanions('flux-dev-q8')).rejects.toThrow(
      `Accept the licence "${LICENCES.flux1DevNonCommercial.name}" before downloading this model.`,
    );
    expect(h.getImageModelsDir).not.toHaveBeenCalled();
    expect(h.enqueueDownload).not.toHaveBeenCalled();
  });

  it('goes on once the licence id is stored', async () => {
    imageInstalled('flux-dev-q8');
    h.getAcceptedLicenceIds.mockResolvedValue([LICENCES.flux1DevNonCommercial.id]);
    expect(await messageThrownBy(() => downloadModelCompanions('flux-dev-q8'))).not.toContain('Accept the licence');
    expect(h.getImageModelsDir).toHaveBeenCalled();
  });

  it('never refuses an imported model: no catalogue profile, no licence, the stored list is not read', async () => {
    imageInstalled('imported-my-own-model');
    expect(await messageThrownBy(() => downloadModelCompanions('imported-my-own-model'))).not.toContain('Accept the licence');
    expect(h.getAcceptedLicenceIds).not.toHaveBeenCalled();
    expect(h.getImageModelsDir).toHaveBeenCalled();
  });

  it('answers the not-installed error before any licence check', async () => {
    await expect(downloadModelCompanions('flux-dev-q8')).rejects.toThrow('Model not installed: flux-dev-q8');
    expect(h.getAcceptedLicenceIds).not.toHaveBeenCalled();
  });
});

describe('downloadVideoModelCompanions — licence guard (X74)', () => {
  const serve = (entry: ReturnType<typeof videoProfile>): void => {
    h.videoProfileById.mockImplementation((id: string) => (id === VIDEO_ID ? entry : undefined));
  };

  it("refuses a model whose own licence was not accepted, before any folder work", async () => {
    serve(videoProfile(LICENCES.stabilityCommunity));
    await expect(downloadVideoModelCompanions(VIDEO_ID)).rejects.toThrow(`Accept the licence "${LICENCES.stabilityCommunity.name}"`);
    expect(h.getVideoModelsDir).not.toHaveBeenCalled();
    expect(h.missingVideoCompanionsFor).not.toHaveBeenCalled();
    expect(h.enqueueDownload).not.toHaveBeenCalled();
  });

  it("refuses on a companion's licence too", async () => {
    serve(videoProfile(undefined, LICENCES.flux1DevNonCommercial));
    await expect(downloadVideoModelCompanions(VIDEO_ID)).rejects.toThrow(`Accept the licence "${LICENCES.flux1DevNonCommercial.name}"`);
    expect(h.getVideoModelsDir).not.toHaveBeenCalled();
  });

  it('goes on once every licence id is stored', async () => {
    serve(videoProfile(LICENCES.stabilityCommunity, LICENCES.flux1DevNonCommercial));
    h.getAcceptedLicenceIds.mockResolvedValue([LICENCES.stabilityCommunity.id, LICENCES.flux1DevNonCommercial.id]);
    expect(await messageThrownBy(() => downloadVideoModelCompanions(VIDEO_ID))).toBe('');
    expect(h.getVideoModelsDir).toHaveBeenCalled();
  });

  it('answers the unknown-model error before any licence check', async () => {
    await expect(downloadVideoModelCompanions('no-such-model')).rejects.toThrow('Unknown video model: no-such-model');
    expect(h.getAcceptedLicenceIds).not.toHaveBeenCalled();
  });
});
