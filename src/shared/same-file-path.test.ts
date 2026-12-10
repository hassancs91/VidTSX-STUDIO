import { describe, expect, it } from 'vitest';
import { sameFilePath } from './same-file-path';

describe('sameFilePath', () => {
  it('ignores slashes and letter case', () => {
    expect(sameFilePath('D:\\w\\Intro.tsx', 'd:/w/intro.tsx')).toBe(true);
  });
  it('tells different files and missing paths apart', () => {
    expect(sameFilePath('D:/w/a.tsx', 'D:/w/b.tsx')).toBe(false);
    expect(sameFilePath('', 'D:/w/a.tsx')).toBe(false);
    expect(sameFilePath(null, null)).toBe(false);
  });
});
