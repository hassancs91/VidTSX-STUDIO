// Video model download × the licence guard (release 2.0, X73): the full
// download of a catalogue model stops before any folder or network work when
// its licence, or a companion's, was not accepted, and goes on once it was.
import { beforeEach, describe, expect, it, vi } from 'vitest';

const h = vi.hoisted(() => ({
  mkdir: vi.fn(),
  enqueueDownload: vi.fn(),
  videoProfileById: vi.fn(),
  missingCompanionsFor: vi.fn(),
  getVideoModelsDir: vi.fn(),
  getAcceptedLicenceIds: vi.fn(),
}));

vi.mock('fs/promises', () => ({ default: { mkdir: h.mkdir } }));
vi.mock('./download-manager', () => ({ enqueueDownload: h.enqueueDownload }));
vi.mock('./sdvideo-library', () => ({
  videoProfileById: h.videoProfileById,
  missingCompanionsFor: h.missingCompanionsFor,
  getVideoModelsDir: h.getVideoModelsDir,
}));
vi.mock('./licence-acks', () => ({ getAcceptedLicenceIds: h.getAcceptedLicenceIds }));

import type { ModelLicence } from '@shared/model-library/licence';
import { LICENCES } from '@shared/model-library/licences';
import { downloadVideoProfileModel } from './sdvideo-download';

const MODEL_ID = 'licence-test-model';

/** A catalogue-shaped entry: its own licence plus a text encoder under the Gemma terms. */
function profile(licence?: ModelLicence, encoderLicence?: ModelLicence) {
  return {
    id: MODEL_ID,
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

/** Runs the download and answers what it threw, if anything. */
async function thrownBy(profileId: string): Promise<unknown> {
  try {
    await downloadVideoProfileModel(profileId);
    return undefined;
  } catch (err) {
    return err;
  }
}

function serve(entry: ReturnType<typeof profile>): void {
  h.videoProfileById.mockImplementation((id: string) => (id === MODEL_ID ? entry : undefined));
}

beforeEach(() => {
  vi.clearAllMocks();
  h.getAcceptedLicenceIds.mockResolvedValue([]);
  h.getVideoModelsDir.mockResolvedValue('X:/models/video');
  h.missingCompanionsFor.mockResolvedValue([]);
  h.enqueueDownload.mockResolvedValue(undefined);
  h.mkdir.mockResolvedValue(undefined);
  serve(profile(LICENCES.ltx2Community, LICENCES.gemma));
});

describe('downloadVideoProfileModel — licence guard (X73)', () => {
  it('refuses a model whose licence was not accepted and starts nothing', async () => {
    await expect(downloadVideoProfileModel(MODEL_ID)).rejects.toThrow(
      `Accept the licence "${LICENCES.ltx2Community.name}" before downloading this model.`,
    );
    expect(h.getVideoModelsDir).not.toHaveBeenCalled();
    expect(h.mkdir).not.toHaveBeenCalled();
    expect(h.enqueueDownload).not.toHaveBeenCalled();
  });

  it('refuses on a companion’s licence when only the model’s own was accepted', async () => {
    h.getAcceptedLicenceIds.mockResolvedValue([LICENCES.ltx2Community.id]);
    await expect(downloadVideoProfileModel(MODEL_ID)).rejects.toThrow(
      `Accept the licence "${LICENCES.gemma.name}" before downloading this model.`,
    );
    expect(h.enqueueDownload).not.toHaveBeenCalled();
  });

  it('goes on once every licence id is stored', async () => {
    h.getAcceptedLicenceIds.mockResolvedValue([LICENCES.ltx2Community.id, LICENCES.gemma.id]);
    const err = await thrownBy(MODEL_ID);
    expect(String(err instanceof Error ? err.message : '')).not.toContain('Accept the licence');
    expect(h.getVideoModelsDir).toHaveBeenCalled();
  });

  it('does not read the stored list for a permissive model or one with no licence', async () => {
    serve(profile(LICENCES.apache2, LICENCES.apache2));
    await thrownBy(MODEL_ID);
    serve(profile());
    await thrownBy(MODEL_ID);
    expect(h.getAcceptedLicenceIds).not.toHaveBeenCalled();
    expect(h.getVideoModelsDir).toHaveBeenCalledTimes(2);
  });

  it('answers the unknown-model error before any licence check', async () => {
    await expect(downloadVideoProfileModel('no-such-model')).rejects.toThrow('Unknown video model: no-such-model');
    expect(h.getAcceptedLicenceIds).not.toHaveBeenCalled();
  });
});
