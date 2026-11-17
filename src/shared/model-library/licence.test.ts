import { describe, expect, it } from 'vitest';
import {
  companionLicences,
  licenceDataProblems,
  licenceFieldsFor,
  licenceProblems,
  licencesToAccept,
  mayBeRecommended,
  needsAcceptance,
  needsAcknowledgement,
  needsNonCommercialDialog,
  type ModelLicence,
} from './licence';
import { LICENCES, civitaiCreatorTerms } from './licences';

const permissive: ModelLicence = { id: 'p', name: 'P', level: 'permissive', url: 'https://example.org/p' };
const conditional: ModelLicence = { id: 'c', name: 'C', level: 'conditional', url: 'https://example.org/c', note: 'A note.' };
const nonCommercial: ModelLicence = { id: 'n', name: 'N', level: 'non-commercial', url: 'https://example.org/n', note: 'A note.' };

describe('licence rules (decision 2)', () => {
  it('a permissive licence needs nothing before a download', () => {
    expect(needsAcceptance(permissive)).toBe(false);
    expect(needsAcknowledgement(permissive)).toBe(false);
    expect(needsNonCommercialDialog(permissive)).toBe(false);
    expect(mayBeRecommended(permissive)).toBe(true);
  });

  it('a conditional licence needs the one click and may stay recommended', () => {
    expect(needsAcceptance(conditional)).toBe(true);
    expect(needsAcknowledgement(conditional)).toBe(true);
    expect(needsNonCommercialDialog(conditional)).toBe(false);
    expect(mayBeRecommended(conditional)).toBe(true);
  });

  it('a non-commercial licence needs the dialog and is never recommended', () => {
    expect(needsAcceptance(nonCommercial)).toBe(true);
    expect(needsAcknowledgement(nonCommercial)).toBe(false);
    expect(needsNonCommercialDialog(nonCommercial)).toBe(true);
    expect(mayBeRecommended(nonCommercial)).toBe(false);
  });
});

describe('licencesToAccept', () => {
  it('lists each licence that needs acceptance once, in order, skipping permissive and missing ones', () => {
    expect(licencesToAccept([conditional, permissive, undefined, nonCommercial, conditional], [])).toEqual([
      conditional,
      nonCommercial,
    ]);
  });

  it('drops the ids already accepted', () => {
    expect(licencesToAccept([conditional, nonCommercial], ['c'])).toEqual([nonCommercial]);
    expect(licencesToAccept([conditional, nonCommercial], ['c', 'n'])).toEqual([]);
  });
});

describe('companionLicences / licenceFieldsFor', () => {
  const meta = { companions: [{ licence: permissive }, { licence: conditional }, {}, { licence: conditional }, null] };

  it('returns the companions licences that are not the model own, each once', () => {
    expect(companionLicences(meta, permissive)).toEqual([conditional]);
    expect(companionLicences(meta)).toEqual([permissive, conditional]);
  });

  it('is empty for a meta without companions', () => {
    expect(companionLicences(undefined)).toEqual([]);
    expect(companionLicences({ companions: 'x' })).toEqual([]);
    expect(companionLicences({})).toEqual([]);
  });

  it('builds only the fields that exist', () => {
    expect(licenceFieldsFor({ meta: {} })).toEqual({});
    expect(licenceFieldsFor({ licence: permissive, meta: {} })).toEqual({ licence: permissive });
    expect(licenceFieldsFor({ licence: permissive, meta })).toEqual({ licence: permissive, companionLicences: [conditional] });
  });
});

describe('licenceProblems (the coverage rules)', () => {
  it('accepts a complete entry', () => {
    expect(licenceProblems({ id: 'm', licence: conditional, recommended: true })).toEqual([]);
    expect(licenceProblems({ id: 'm', licence: nonCommercial })).toEqual([]);
  });

  it('reports a missing licence', () => {
    expect(licenceProblems({ id: 'm' })).toEqual(['m: no licence']);
  });

  it('reports a non-commercial entry that is recommended', () => {
    expect(licenceProblems({ id: 'm', licence: nonCommercial, recommended: true })).toEqual([
      'm: a non-commercial model is marked recommended',
    ]);
  });

  it('reports a conditional or non-commercial licence without a note, and a bad link', () => {
    expect(licenceDataProblems({ ...conditional, note: ' ' })).toEqual(['a conditional licence needs a note']);
    expect(licenceDataProblems({ ...nonCommercial, note: undefined })).toEqual(['a non-commercial licence needs a note']);
    expect(licenceDataProblems({ ...permissive, url: 'http://example.org' })).toEqual(['licence url is not an https link']);
    expect(licenceDataProblems({ ...permissive, id: '', name: '' })).toEqual(['licence id is empty', 'licence name is empty']);
  });
});

describe('the licence data', () => {
  const all: ModelLicence[] = [...Object.values(LICENCES), civitaiCreatorTerms(4384, 'dreamshaper')];

  it('every licence is complete', () => {
    expect(all.flatMap((l) => licenceDataProblems(l).map((p) => `${l.id}: ${p}`))).toEqual([]);
  });

  it('licence ids are unique (acceptance is stored per id)', () => {
    const ids = all.map((l) => l.id);
    expect(new Set(ids).size).toBe(ids.length);
  });

  it('a note carries no link: the link is the url field', () => {
    expect(all.filter((l) => /https?:\/\//.test(l.note ?? '')).map((l) => l.id)).toEqual([]);
  });

  it('each Civitai model page is its own licence', () => {
    const a = civitaiCreatorTerms(4384, 'dreamshaper');
    const b = civitaiCreatorTerms(133005, 'juggernaut-xl');
    expect(a.id).toBe('civitai-4384');
    expect(a.url).toBe('https://civitai.com/models/4384/dreamshaper');
    expect(a.id).not.toBe(b.id);
    expect(a.level).toBe('conditional');
  });
});

// Coverage per catalogue. Filled and tested next to its catalogue: image and
// video (`model-licences.test.ts` in `src/local-image-engine` and
// `src/local-video-engine`), whisper (`src/main/services/whisper-models.test.ts`),
// embeddings, local LLM, Python models, analysis models and audio (`model-licences.test.ts` in
// `src/embedding-engine`, `src/llm-engine`, `src/main/services/python-models`, `src/analysis-engine`,
// `src/audio-engine`).

// L1 is closed (release 2.0): every catalogue named above is filled, and no `it.todo` is left.
describe('the licence constants (L1, final count)', () => {
  it('holds 22 licences: 2 permissive, 12 conditional, 8 non-commercial', () => {
    const count = (level: string): number => Object.values(LICENCES).filter((l) => l.level === level).length;
    expect(Object.keys(LICENCES)).toHaveLength(22);
    expect([count('permissive'), count('conditional'), count('non-commercial')]).toEqual([2, 12, 8]);
  });
});
