import { describe, expect, it } from 'vitest';
import { companionLicences, licenceDataProblems, licenceProblems } from '@shared/model-library/licence';
import { SD_MODEL_CATALOG } from './model-registry';
import type { CompanionRequirement } from './types';

const byId = (id: string) => {
  const profile = SD_MODEL_CATALOG.find((p) => p.id === id);
  if (!profile) throw new Error(`no catalogue entry ${id}`);
  return profile;
};
const idsAt = (level: string) =>
  SD_MODEL_CATALOG.filter((p) => p.licence.level === level)
    .map((p) => p.id)
    .sort();

const companionsOf = (meta: unknown): CompanionRequirement[] => {
  const companions = (meta as { companions?: CompanionRequirement[] } | null)?.companions;
  return Array.isArray(companions) ? companions : [];
};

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

  it('every companion file has a licence', () => {
    const missing = SD_MODEL_CATALOG.flatMap((p) =>
      companionsOf(p.meta)
        .filter((c) => !c.licence)
        .map((c) => `${p.id} / ${c.fileNames[0]}`),
    );
    expect(missing).toEqual([]);
  });

  // X70: the link, the licence, the size and the hash are those of the Comfy-Org
  // copy (Apache-2.0 tag), not of black-forest-labs/FLUX.2-dev (non-commercial tag).
  it('the FLUX.2 VAE companion carries the licence of the repo it links', () => {
    const vaes = SD_MODEL_CATALOG.filter((p) => p.meta.family === 'flux2')
      .flatMap((p) => companionsOf(p.meta))
      .filter((c) => c.fileNames.includes('flux2-vae.safetensors'));
    expect(vaes.length).toBeGreaterThan(0);
    for (const vae of vaes) {
      expect(vae.licence).toEqual({
        id: 'apache-2.0',
        name: 'Apache-2.0',
        level: 'permissive',
        url: 'https://www.apache.org/licenses/LICENSE-2.0',
      });
      expect(vae.sourceUrl).toBe('https://huggingface.co/Comfy-Org/Flux-2-Klein-4B');
      expect(vae.sizeBytes).toBe(336_211_292);
      expect(vae.sha256).toBe('868fe7b343cc8f3a19dbcfcafbc3d5f888802be3f89bd81b65b3621a066ce8f3');
      expect(vae.downloadUrl).toBeUndefined();
    }
  });
});

// T02: MOSS-Image downloads the same VAE bytes from the repo it names
// (Comfy-Org/MOSS-Image, Apache-2.0), with that repo's link.
describe('MOSS-Image licences (T02)', () => {
  const moss = SD_MODEL_CATALOG.filter((p) => p.meta.family === 'moss');

  it('the model and every companion are Apache-2.0', () => {
    expect(moss.length).toBe(2);
    for (const p of moss) {
      expect(p.licence.id).toBe('apache-2.0');
      expect(p.licence.level).toBe('permissive');
      expect(companionsOf(p.meta).map((c) => c.licence?.id)).toEqual(['apache-2.0', 'apache-2.0', 'apache-2.0']);
    }
  });

  it('the VAE links Comfy-Org/MOSS-Image and keeps the FLUX.2 VAE hash', () => {
    const vae = companionsOf(moss[0].meta).find((c) => c.kind === 'vae');
    expect(vae?.sourceUrl).toBe('https://huggingface.co/Comfy-Org/MOSS-Image');
    expect(vae?.downloadUrl).toBe('https://huggingface.co/Comfy-Org/MOSS-Image/resolve/main/vae/flux2-vae.safetensors');
    expect(vae?.sha256).toBe('868fe7b343cc8f3a19dbcfcafbc3d5f888802be3f89bd81b65b3621a066ce8f3');
  });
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

  it('the recommended list after decision 2 and RCS-1 (pin)', () => {
    expect(SD_MODEL_CATALOG.filter((p) => p.recommended).map((p) => p.id)).toEqual([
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
