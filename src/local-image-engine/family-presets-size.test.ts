/**
 * Review T05 finding (task T79): MOSS-Image's work pushed family-presets.ts from
 * 245 to 329 lines, past the ~300-line limit in CLAUDE.md, and the file held
 * four jobs (companion files, family presets, parameter schemas, hardware
 * requirements). The Modularity rule: one job per file, no catch-alls. The split
 * files (family-companions, family-param-schemas, family-requirements) are held
 * to the same limit.
 */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

const SPLIT_FILES = ['family-companions.ts', 'family-param-schemas.ts', 'family-requirements.ts'];

describe('family-presets.ts size (T79)', () => {
  it('stays within the 300-line limit', () => {
    const text = readFileSync(join(__dirname, 'family-presets.ts'), 'utf-8');
    expect(text.split(/\r?\n/).length).toBeLessThanOrEqual(300);
  });

  for (const name of SPLIT_FILES) {
    it(`${name} stays within the 300-line limit`, () => {
      const text = readFileSync(join(__dirname, name), 'utf-8');
      expect(text.split(/\r?\n/).length).toBeLessThanOrEqual(300);
    });
  }
});
