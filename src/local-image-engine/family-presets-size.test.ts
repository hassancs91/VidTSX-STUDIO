/**
 * Review T05 finding (task T79): MOSS-Image's work pushed family-presets.ts from
 * 245 to 329 lines, past the ~300-line limit in CLAUDE.md, and the file now
 * holds four jobs (companion files, family presets, parameter schemas, hardware
 * requirements). The Modularity rule: one job per file, no catch-alls.
 */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

describe('family-presets.ts size (T79)', () => {
  it.fails('stays within the 300-line limit', () => {
    const text = readFileSync(join(__dirname, 'family-presets.ts'), 'utf-8');
    expect(text.split(/\r?\n/).length).toBeLessThanOrEqual(300);
  });
});
