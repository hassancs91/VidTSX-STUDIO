import { describe, expect, it } from 'vitest';
import { PROJECT_TAGS_MAX, PROJECT_TAG_MAX_CHARS, normalizeTags } from './project-tags';

describe('normalizeTags', () => {
  it('trims, folds spaces and keeps the order', () => {
    expect(normalizeTags(['  Client A ', 'short   form', 'عربي'])).toEqual(['Client A', 'short form', 'عربي']);
  });

  it('drops empty tags, repeats that differ by case, and anything that is not text', () => {
    expect(normalizeTags(['Promo', '', '   ', 'promo', 'PROMO ', 7, null, { a: 1 }, 'Other'])).toEqual(['Promo', 'Other']);
  });

  it('cuts a long tag and a long list', () => {
    expect(normalizeTags(['x'.repeat(100)])[0]).toHaveLength(PROJECT_TAG_MAX_CHARS);
    expect([...normalizeTags(['🎬'.repeat(100)])[0]]).toHaveLength(PROJECT_TAG_MAX_CHARS);
    expect(normalizeTags(Array.from({ length: 50 }, (_, i) => `tag ${i}`))).toHaveLength(PROJECT_TAGS_MAX);
  });

  it('gives no tags for anything that is not a list', () => {
    for (const bad of [undefined, null, 'promo', 3, { 0: 'promo' }]) expect(normalizeTags(bad)).toEqual([]);
  });
});
