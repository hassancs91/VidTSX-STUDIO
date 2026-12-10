// The licence guard of the model downloads (release 2.0, X73). The UI asks
// before a download; main refuses a catalogue model whose licence, or a
// companion's, needs acceptance and has none stored. A model with nothing to
// accept is never refused and the settings store is not even read.
import { beforeEach, describe, expect, it, vi } from 'vitest';

const h = vi.hoisted(() => ({ getAcceptedLicenceIds: vi.fn() }));

vi.mock('./licence-acks', () => ({ getAcceptedLicenceIds: h.getAcceptedLicenceIds }));

import { LICENCES } from '@shared/model-library/licences';
import { SD_MODEL_CATALOG } from '../../local-image-engine/model-registry';
import { assertLicencesAccepted, licenceRefusalMessage } from './licence-guard';

function imageProfile(id: string) {
  const profile = SD_MODEL_CATALOG.find((p) => p.id === id);
  if (!profile) throw new Error(`not in the image catalogue: ${id}`);
  return profile;
}

/** A model under the LTX-2 licence whose text encoder is under the Gemma terms. */
const twoLicences = {
  licence: LICENCES.ltx2Community,
  meta: { companions: [{ licence: LICENCES.ltx2Community }, { licence: LICENCES.gemma }, {}] },
};

beforeEach(() => {
  vi.clearAllMocks();
  h.getAcceptedLicenceIds.mockResolvedValue([]);
});

describe('licenceRefusalMessage', () => {
  it('names the licence in plain words', () => {
    expect(licenceRefusalMessage(LICENCES.gemma)).toBe(
      `Accept the licence "${LICENCES.gemma.name}" before downloading this model.`,
    );
  });
});

describe('assertLicencesAccepted', () => {
  it('lets a permissive model through without reading the stored list', async () => {
    await expect(assertLicencesAccepted(imageProfile('flux2-klein-4b-q4'))).resolves.toBeUndefined();
    await expect(assertLicencesAccepted(imageProfile('flux-schnell-q4'))).resolves.toBeUndefined();
    expect(h.getAcceptedLicenceIds).not.toHaveBeenCalled();
  });

  it('never refuses a model with no licence (an imported one)', async () => {
    await expect(assertLicencesAccepted({})).resolves.toBeUndefined();
    await expect(assertLicencesAccepted({ meta: { companions: [{}] } })).resolves.toBeUndefined();
    await expect(assertLicencesAccepted({ meta: null })).resolves.toBeUndefined();
    expect(h.getAcceptedLicenceIds).not.toHaveBeenCalled();
  });

  it('refuses a conditional licence that was not accepted, by name', async () => {
    await expect(assertLicencesAccepted(imageProfile('sd35-large-turbo-q4'))).rejects.toThrow(
      `Accept the licence "${LICENCES.stabilityCommunity.name}" before downloading this model.`,
    );
  });

  it('refuses a non-commercial licence that was not accepted, by name', async () => {
    await expect(assertLicencesAccepted(imageProfile('flux-dev-q8'))).rejects.toThrow(
      `Accept the licence "${LICENCES.flux1DevNonCommercial.name}" before downloading this model.`,
    );
  });

  it('lets the model through once its licence id is stored', async () => {
    h.getAcceptedLicenceIds.mockResolvedValue([LICENCES.flux1DevNonCommercial.id]);
    await expect(assertLicencesAccepted(imageProfile('flux-dev-q8'))).resolves.toBeUndefined();
    expect(h.getAcceptedLicenceIds).toHaveBeenCalledTimes(1);
  });

  it('is not satisfied by the acceptance of another licence', async () => {
    h.getAcceptedLicenceIds.mockResolvedValue([LICENCES.stabilityCommunity.id]);
    await expect(assertLicencesAccepted(imageProfile('flux-dev-q8'))).rejects.toThrow(
      licenceRefusalMessage(LICENCES.flux1DevNonCommercial),
    );
  });

  it('counts the licences of the companion files, the model’s own first', async () => {
    await expect(assertLicencesAccepted(twoLicences)).rejects.toThrow(
      licenceRefusalMessage(LICENCES.ltx2Community),
    );

    h.getAcceptedLicenceIds.mockResolvedValue([LICENCES.ltx2Community.id]);
    await expect(assertLicencesAccepted(twoLicences)).rejects.toThrow(licenceRefusalMessage(LICENCES.gemma));

    h.getAcceptedLicenceIds.mockResolvedValue([LICENCES.gemma.id, LICENCES.ltx2Community.id]);
    await expect(assertLicencesAccepted(twoLicences)).resolves.toBeUndefined();
  });

  it('throws a plain Error (no shared error code)', async () => {
    const err: unknown = await assertLicencesAccepted(twoLicences).then(
      () => undefined,
      (e: unknown) => e,
    );
    expect(err).toBeInstanceOf(Error);
    expect((err as Error).constructor).toBe(Error);
  });
});
