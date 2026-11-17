import { describe, expect, it } from 'vitest';
import { companionLicences, licenceDataProblems, licenceProblems } from '@shared/model-library/licence';
import { SD_MODEL_CATALOG } from './model-registry';

const byId = (id: string) => {
  const profile = SD_MODEL_CATALOG.find((p) => p.id === id);
  if (!profile) throw new Error(`no catalogue entry ${id}`);
  return profile;
};
const idsAt = (level: string) =>
  SD_MODEL_CATALOG.filter((p) => p.licence.level === level)
    .map((p) => p.id)
    .sort();

describe('image catalogue: licence coverage (L1)', () => {
  it('every entry has a complete licence, and no non-commercial entry is recommended', () => {
    expect(SD_MODEL_CATALOG.flatMap(licenceProblems)).toEqual([]);
  });

  it('every companion licence is complete', () => {
    const problems = SD_MODEL_CATALOG.flatMap((p) =>
      companionLicences(p.meta).flatMap((l) => licenceDataProblems(l).map((x) => `${p.id} / ${l.id}: ${x}`)),
    );
    expect(problems).toEqual([]);
  });

  // The licence of the FLUX.2 VAE file was not established: its source page
  // (black-forest-labs/FLUX.2-dev) is tagged non-commercial, while FLUX.2 klein 4B
  // is Apache-2.0. Until it is read, that companion carries no licence.
  it.todo('the FLUX.2 VAE companion has a licence');
});

describe('image catalogue: decision 2', () => {
  it('the non-commercial entries are exactly these (pin: update it with the catalogue)', () => {
    expect(idsAt('non-commercial')).toEqual([
      'flux-dev-q2k',
      'flux-dev-q3k',
      'flux-dev-q4',
      'flux-dev-q8',
      'flux-fill-dev-q4',
      'flux-mini-q4',
      'flux2-klein-9b-q4',
      'sd15-deliberate-v3',
      'sdxl-turbo-q8',
    ]);
  });

  it('FLUX.2 klein 9B lost its recommended mark and sits behind the non-commercial dialog', () => {
    const klein9b = byId('flux2-klein-9b-q4');
    expect(klein9b.recommended).toBeFalsy();
    expect(klein9b.licence.id).toBe('flux-non-commercial-license');
  });

  it('SD 3.5 is conditional (Stability AI Community License) and keeps its recommended entry', () => {
    const sd35 = SD_MODEL_CATALOG.filter((p) => p.id.startsWith('sd35-'));
    expect(sd35.map((p) => p.id)).toEqual(['sd35-medium-q4', 'sd35-medium-q8', 'sd35-large-q4', 'sd35-large-q8', 'sd35-large-turbo-q4']);
    expect(sd35.map((p) => p.licence.id)).toEqual(Array(5).fill('stabilityai-ai-community'));
    expect(sd35.map((p) => p.licence.level)).toEqual(Array(5).fill('conditional'));
    expect(byId('sd35-large-turbo-q4').recommended).toBe(true);
  });

  it('the recommended list after decision 2 (pin)', () => {
    expect(SD_MODEL_CATALOG.filter((p) => p.recommended).map((p) => p.id)).toEqual([
      'bk-sdm-tiny-q4_0',
      'sd15-base-q8',
      'sdxl-lightning',
      'sd35-large-turbo-q4',
      'flux2-klein-4b-q4',
      'flux-schnell-q4',
    ]);
  });

  it('the Apache-2.0 FLUX models are permissive', () => {
    for (const id of ['flux2-klein-4b-q4', 'flux2-klein-4b-q8', 'flux-schnell', 'flux-schnell-q4']) {
      expect(byId(id).licence.id).toBe('apache-2.0');
    }
  });

  it('each Civitai model has its own licence id (the creator sets the terms per page)', () => {
    const civitai = SD_MODEL_CATALOG.filter((p) => p.sourceUrl.startsWith('https://civitai.com/'));
    expect(civitai).toHaveLength(6);
    expect(civitai.map((p) => p.licence.url)).toEqual(civitai.map((p) => p.sourceUrl));
    expect(new Set(civitai.map((p) => p.licence.id)).size).toBe(6);
  });
});
