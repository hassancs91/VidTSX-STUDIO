import { describe, expect, it } from 'vitest';
import { companionLicences, licenceDataProblems, licenceProblems } from '@shared/model-library/licence';
import { VIDEO_MODEL_CATALOG } from './model-registry';

const byId = (id: string) => {
  const profile = VIDEO_MODEL_CATALOG.find((p) => p.id === id);
  if (!profile) throw new Error(`no catalogue entry ${id}`);
  return profile;
};
const WAN = ['wan21-t2v-1.3b-q4', 'wan21-t2v-1.3b-q8', 'wan22-ti2v-5b-q4', 'wan21-t2v-14b-q4', 'wan21-i2v-14b-480p-q4'];
const LTX = ['ltx23-distilled-22b-q3ks', 'ltx23-dev-22b-q4'];

describe('video catalogue: licence coverage (L1)', () => {
  it('every entry has a complete licence, and no non-commercial entry is recommended', () => {
    expect(VIDEO_MODEL_CATALOG.flatMap(licenceProblems)).toEqual([]);
  });

  it('every companion file carries a complete licence', () => {
    const problems = VIDEO_MODEL_CATALOG.flatMap((p) =>
      (p.meta.companions ?? []).flatMap((c) =>
        c.licence
          ? licenceDataProblems(c.licence).map((x) => `${p.id} / ${c.kind}: ${x}`)
          : [`${p.id} / ${c.kind}: no licence`],
      ),
    );
    expect(problems).toEqual([]);
  });

  it('no video entry is non-commercial today (pin: a new one needs the dialog)', () => {
    expect(VIDEO_MODEL_CATALOG.filter((p) => p.licence.level === 'non-commercial').map((p) => p.id)).toEqual([]);
  });
});

describe('video catalogue: decision 2 and X54', () => {
  it('LTX-2.3 is conditional (LTX-2 Community License Agreement)', () => {
    for (const id of LTX) {
      expect(byId(id).licence.id).toBe('ltx-2-community-license-agreement');
      expect(byId(id).licence.level).toBe('conditional');
    }
  });

  it('LTX-2.3 brings the Gemma text encoder, which has its own terms', () => {
    for (const id of LTX) {
      const profile = byId(id);
      expect(companionLicences(profile.meta, profile.licence).map((l) => l.id)).toEqual(['gemma']);
    }
  });

  it('the Wan models and LingBot are Apache-2.0, with nothing more to accept', () => {
    for (const id of [...WAN, 'lingbot-dense-1.3b']) {
      const profile = byId(id);
      expect(profile.licence.id).toBe('apache-2.0');
      expect(companionLicences(profile.meta, profile.licence)).toEqual([]);
    }
  });

  it('each Wan few-step LoRA carries the licence of its origin (X54)', () => {
    for (const id of WAN) {
      const loras = (byId(id).meta.companions ?? []).filter((c) => c.kind === 'lora');
      expect(loras).toHaveLength(1);
      expect(loras[0].licence?.id).toBe('apache-2.0');
    }
  });
});
