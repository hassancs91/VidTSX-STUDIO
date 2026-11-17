// Image model download × the licence guard (release 2.0, X73): the full
// download of a catalogue model stops before any folder or network work when
// its licence was not accepted, and goes on once it was.
import { beforeEach, describe, expect, it, vi } from 'vitest';

const h = vi.hoisted(() => ({
  mkdir: vi.fn(),
  enqueueDownload: vi.fn(),
  getImageModelsDir: vi.fn(),
  getLastScan: vi.fn(),
  scanImageLibrary: vi.fn(),
  missingCompanionsFor: vi.fn(),
  getAcceptedLicenceIds: vi.fn(),
}));

vi.mock('fs/promises', () => ({ default: { mkdir: h.mkdir } }));
vi.mock('./download-manager', () => ({ enqueueDownload: h.enqueueDownload }));
vi.mock('./sdimage-library', () => ({
  getImageModelsDir: h.getImageModelsDir,
  getLastScan: h.getLastScan,
  scanImageLibrary: h.scanImageLibrary,
}));
vi.mock('./sdimage-companions', () => ({ missingCompanionsFor: h.missingCompanionsFor }));
vi.mock('./licence-acks', () => ({ getAcceptedLicenceIds: h.getAcceptedLicenceIds }));

import { LICENCES } from '@shared/model-library/licences';
import { downloadProfileModel } from './sdimage-download';

/** Runs the download and answers what it threw, if anything. */
async function thrownBy(profileId: string): Promise<unknown> {
  try {
    await downloadProfileModel(profileId);
    return undefined;
  } catch (err) {
    return err;
  }
}

beforeEach(() => {
  vi.clearAllMocks();
  h.getAcceptedLicenceIds.mockResolvedValue([]);
  h.getImageModelsDir.mockResolvedValue('X:/models/image');
  h.missingCompanionsFor.mockResolvedValue([]);
  h.enqueueDownload.mockResolvedValue(undefined);
  h.mkdir.mockResolvedValue(undefined);
});

describe('downloadProfileModel — licence guard (X73)', () => {
  it('refuses a non-commercial model whose licence was not accepted and starts nothing', async () => {
    await expect(downloadProfileModel('flux-dev-q8')).rejects.toThrow(
      `Accept the licence "${LICENCES.flux1DevNonCommercial.name}" before downloading this model.`,
    );
    expect(h.getImageModelsDir).not.toHaveBeenCalled();
    expect(h.mkdir).not.toHaveBeenCalled();
    expect(h.enqueueDownload).not.toHaveBeenCalled();
  });

  it('refuses a recommended model under a conditional licence the same way', async () => {
    await expect(downloadProfileModel('sd35-large-turbo-q4')).rejects.toThrow(
      `Accept the licence "${LICENCES.stabilityCommunity.name}" before downloading this model.`,
    );
    expect(h.enqueueDownload).not.toHaveBeenCalled();
  });

  it('goes on once the licence id is stored', async () => {
    h.getAcceptedLicenceIds.mockResolvedValue([LICENCES.flux1DevNonCommercial.id]);
    const err = await thrownBy('flux-dev-q8');
    expect(String(err instanceof Error ? err.message : '')).not.toContain('Accept the licence');
    expect(h.getImageModelsDir).toHaveBeenCalled();
  });

  it('does not read the stored list for a permissive model', async () => {
    await thrownBy('flux2-klein-4b-q4');
    expect(h.getAcceptedLicenceIds).not.toHaveBeenCalled();
    expect(h.getImageModelsDir).toHaveBeenCalled();
  });

  it('answers the unknown-model error before any licence check', async () => {
    await expect(downloadProfileModel('no-such-model')).rejects.toThrow('Unknown model: no-such-model');
    expect(h.getAcceptedLicenceIds).not.toHaveBeenCalled();
  });
});
