import { describe, expect, it } from 'vitest';
import { licenceProblems } from '@shared/model-library/licence';
import { WHISPER_MODEL_DEFINITIONS } from './whisper-models';

describe('whisper catalogue: the list (moved out of whisper.ts, unchanged)', () => {
  it('names the five models with their exact sizes, in order', () => {
    expect(WHISPER_MODEL_DEFINITIONS.map((m) => [m.id, m.name, m.size, m.sizeBytes])).toEqual([
      ['tiny', 'Tiny', '75 MB', 77_691_713],
      ['base', 'Base', '142 MB', 147_951_465],
      ['small', 'Small', '466 MB', 487_601_967],
      ['medium', 'Medium', '1.5 GB', 1_533_763_059],
      ['large-v3', 'Large-v3', '3.1 GB', 3_095_033_483],
    ]);
  });
});

describe('whisper catalogue: licence coverage (L1)', () => {
  it('every entry has a complete licence', () => {
    expect(WHISPER_MODEL_DEFINITIONS.flatMap(licenceProblems)).toEqual([]);
  });

  it('every entry is MIT, which needs no acceptance (pin: update it with the catalogue)', () => {
    for (const model of WHISPER_MODEL_DEFINITIONS) {
      expect(model.licence).toEqual({
        id: 'mit',
        name: 'MIT',
        level: 'permissive',
        url: 'https://opensource.org/license/mit',
      });
    }
  });
});
