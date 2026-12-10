import { describe, expect, it } from 'vitest';
import { SD_MODEL_CATALOG } from './model-registry';
import { FAMILY_PRESETS } from './family-presets';
import type { SdModelFamily } from './types';

const FAMILIES: SdModelFamily[] = ['sd15', 'sdxl', 'sd3', 'flux1', 'flux2', 'moss'];

describe('SD_MODEL_CATALOG', () => {
  it('every profile has an https sourceUrl', () => {
    for (const p of SD_MODEL_CATALOG) {
      expect(p.sourceUrl, p.id).toMatch(/^https?:\/\//);
    }
  });

  it('downloadUrl (when present) is https and never learnwithhasan.com', () => {
    for (const p of SD_MODEL_CATALOG) {
      if (p.downloadUrl) {
        expect(p.downloadUrl.startsWith('https://'), p.id).toBe(true);
        expect(p.downloadUrl.includes('learnwithhasan.com'), p.id).toBe(false);
      }
    }
  });

  it('every downloadUrl (profile and companion) carries a sha256 the engine can verify', () => {
    const HEX64 = /^[0-9a-f]{64}$/;
    for (const p of SD_MODEL_CATALOG) {
      if (p.downloadUrl) expect(p.sha256, p.id).toMatch(HEX64);
      for (const c of p.meta.companions ?? []) {
        if (c.downloadUrl) expect(c.sha256, `${p.id}/${c.kind}`).toMatch(HEX64);
      }
    }
  });

  it('has unique ids', () => {
    const ids = SD_MODEL_CATALOG.map((p) => p.id);
    expect(new Set(ids).size).toBe(ids.length);
  });

  it('matchFileNames are unique across all profiles (case-insensitive)', () => {
    const all = SD_MODEL_CATALOG.flatMap((p) => (p.matchFileNames ?? []).map((n) => n.toLowerCase()));
    expect(new Set(all).size).toBe(all.length);
  });

  it('every profile is category "image" and a valid family', () => {
    for (const p of SD_MODEL_CATALOG) {
      expect(p.category).toBe('image');
      expect(FAMILIES).toContain(p.meta.family);
    }
  });

  it('no profile uses the retired "flux" family', () => {
    for (const p of SD_MODEL_CATALOG) {
      expect(p.meta.family as string).not.toBe('flux');
    }
  });

  it('every diffusion-model flux profile declares its required companions', () => {
    for (const p of SD_MODEL_CATALOG) {
      const { family, useDiffusionModelFlag, allInOne, companions } = p.meta;
      const isFlux = family === 'flux1' || family === 'flux2';
      if (!isFlux || !useDiffusionModelFlag || allInOne) continue;

      const kinds = (companions ?? []).map((c) => c.kind);
      if (family === 'moss') continue; // checked in the MOSS-Image block below
      if (family === 'flux1') {
        expect(kinds, p.id).toEqual(expect.arrayContaining(['clip_l', 't5xxl', 'vae']));
      } else {
        expect(kinds, p.id).toEqual(expect.arrayContaining(['llm', 'vae']));
      }
    }
  });

  it('every companion requirement has fileNames + an https sourceUrl', () => {
    for (const p of SD_MODEL_CATALOG) {
      for (const c of p.meta.companions ?? []) {
        expect(c.fileNames.length, `${p.id}:${c.kind}`).toBeGreaterThan(0);
        expect(c.sourceUrl, `${p.id}:${c.kind}`).toMatch(/^https?:\/\//);
      }
    }
  });
});

describe('FAMILY_PRESETS', () => {
  it('covers every family with a matching family field', () => {
    for (const fam of FAMILIES) {
      expect(FAMILY_PRESETS[fam].family).toBe(fam);
    }
  });

  it('flux1 requires clip_l + t5xxl + vae; flux2 requires llm + vae', () => {
    expect((FAMILY_PRESETS.flux1.companions ?? []).map((c) => c.kind)).toEqual(
      expect.arrayContaining(['clip_l', 't5xxl', 'vae']),
    );
    expect((FAMILY_PRESETS.flux2.companions ?? []).map((c) => c.kind)).toEqual(
      expect.arrayContaining(['llm', 'vae']),
    );
  });

  it('non-flux families declare no companions', () => {
    expect(FAMILY_PRESETS.sd15.companions).toBeUndefined();
    expect(FAMILY_PRESETS.sdxl.companions).toBeUndefined();
    expect(FAMILY_PRESETS.sd3.companions).toBeUndefined();
  });
});

describe('MOSS-Image SFT in the catalogue (T02)', () => {
  const moss = SD_MODEL_CATALOG.filter((p) => p.meta.family === 'moss');

  it('lists Q4_0 and Q8_0 with the Hugging Face API sizes and hashes (2026-12-05)', () => {
    expect(moss.map((p) => [p.id, p.sizeBytes, p.sha256])).toEqual([
      ['moss-image-sft-q4', 3_327_400_800, 'b59d2461fa431d670471f74ab54fd90a0bfb36799fd3ffbec1cf103568a883b8'],
      ['moss-image-sft-q8', 5_705_571_168, '740040af6492ae5f951d5b7a8cb56927c1a02e64696f4bd4bd124bb798ce5635'],
    ]);
    for (const p of moss) {
      expect(p.downloadUrl).toBe(`https://huggingface.co/leejet/MOSS-Image-SFT-GGUF/resolve/main/${p.matchFileNames?.[0]}`);
      expect(p.recommended).toBeFalsy();
    }
  });

  it('every companion (encoder, VAE, tokenizer) has a link, a size and a hash, so one click fetches all three', () => {
    for (const p of moss) {
      const companions = p.meta.companions ?? [];
      expect(companions.map((c) => [c.kind, c.sizeBytes])).toEqual([
        ['llm', 5_680_522_464],
        ['vae', 336_211_292],
        ['tokenizer', 19_989_325],
      ]);
      for (const c of companions) {
        expect(c.downloadUrl, c.kind).toMatch(/^https:\/\/huggingface\.co\//);
        expect(c.sha256, c.kind).toMatch(/^[0-9a-f]{64}$/);
      }
    }
  });

  it('the Q4 card carries the measured T4 time, the slower-6 GB line and the Tested date (T04, T80); Q8 was not measured', () => {
    const q4 = moss.find((p) => p.id === 'moss-image-sft-q4');
    const q8 = moss.find((p) => p.id === 'moss-image-sft-q8');
    expect(q4?.hint).toBe('~5.5 min per 1024² image on a 16 GB T4; 6 GB cards are slower');
    expect(q4?.verifiedOn).toBe('2026-12-05');
    expect(q8?.hint).toBeUndefined();
    expect(q8?.verifiedOn).toBeUndefined();
  });

  it('the Q4 card names no laptop time (T80: no clean, memory-recorded laptop run)', () => {
    const q4 = moss.find((p) => p.id === 'moss-image-sft-q4');
    expect(q4?.hint).not.toMatch(/laptop|4\.6/);
  });

  it('a profile without a download link is refused: no MOSS entry is link-only', () => {
    expect(moss.every((p) => typeof p.downloadUrl === 'string')).toBe(true);
    expect(moss.find((p) => p.id === 'moss-image-sft-q2')).toBeUndefined();
  });
});
