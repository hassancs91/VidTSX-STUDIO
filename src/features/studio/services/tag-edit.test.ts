import { describe, expect, it } from 'vitest';
import { PROJECT_TAGS_MAX } from '@shared/studio/project-tags';
import { addTags, removeTag, suggestTags, tagsFull } from './tag-edit';

const full = Array.from({ length: PROJECT_TAGS_MAX }, (_, i) => `t${i}`);

describe('addTags / removeTag', () => {
  it('adds typed tags, split at commas, and takes one away', () => {
    expect(addTags(['a'], ' client b , promo')).toEqual(['a', 'client b', 'promo']);
    expect(removeTag(['a', 'b'], 'a')).toEqual(['b']);
  });

  it('changes nothing for an empty, repeated or one-too-many tag', () => {
    expect(addTags(['a'], '  ,')).toEqual(['a']);
    expect(addTags(['a'], 'A')).toEqual(['a']);
    expect(addTags(full, 'more')).toEqual(full);
    expect(tagsFull(full)).toBe(true);
  });
});

describe('suggestTags', () => {
  it('offers matching known tags the project does not have, at most six', () => {
    expect(suggestTags(['Promo', 'promo', 'Client A', 'Process'], ['client a'], 'pro')).toEqual(['Promo', 'Process']);
    expect(suggestTags(full, [], '')).toHaveLength(6);
  });

  it('offers nothing when the project is full or nothing fits', () => {
    expect(suggestTags(['other'], full, '')).toEqual([]);
    expect(suggestTags(['other'], [], 'zzz')).toEqual([]);
  });
});
