import { describe, expect, it } from 'vitest';
import { licenceProblems } from '@shared/model-library/licence';
import { PYTHON_MODEL_CATALOG } from './registry';

describe('Python models catalogue: licence coverage (L1)', () => {
  it('every entry has a complete licence', () => {
    expect(PYTHON_MODEL_CATALOG.flatMap((p) => licenceProblems({ id: p.id, licence: p.licence }))).toEqual([]);
  });

  it('every entry is permissive: nothing to accept before a download', () => {
    expect(PYTHON_MODEL_CATALOG.filter((p) => p.licence.level !== 'permissive').map((p) => p.id)).toEqual([]);
  });

  it('each entry carries the licence of its weights and links its text (pin: update it with the catalogue)', () => {
    expect(PYTHON_MODEL_CATALOG.map((p) => [p.id, p.licence.id, p.licence.url])).toEqual([
      ['rembg-u2net', 'apache-2.0', 'https://github.com/xuebinqin/U-2-Net/blob/master/LICENSE'],
      ['rembg-isnet', 'apache-2.0', 'https://github.com/xuebinqin/DIS/blob/main/LICENSE.md'],
      ['triposr', 'mit', 'https://opensource.org/license/mit'],
    ]);
  });

  it('the two rembg entries still name both licences on the card', () => {
    for (const id of ['rembg-u2net', 'rembg-isnet']) {
      const name = PYTHON_MODEL_CATALOG.find((p) => p.id === id)?.licence.name ?? "";
      expect(name).toContain('MIT (rembg)');
      expect(name).toContain('Apache-2.0');
    }
  });
});
