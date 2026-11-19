import { describe, expect, it } from 'vitest';
import { escapeClosesImportPack } from './import-pack-escape';

describe('escapeClosesImportPack', () => {
  it('closes on Escape when nothing is installing', () => {
    expect(escapeClosesImportPack('Escape', false)).toBe(true);
  });

  it('never closes while an install is running', () => {
    expect(escapeClosesImportPack('Escape', true)).toBe(false);
  });

  it('ignores every other key', () => {
    expect(escapeClosesImportPack('Enter', false)).toBe(false);
    expect(escapeClosesImportPack('Esc', false)).toBe(false);
    expect(escapeClosesImportPack(' ', false)).toBe(false);
  });
});
