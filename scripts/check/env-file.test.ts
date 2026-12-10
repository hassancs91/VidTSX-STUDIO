import { describe, expect, it } from 'vitest';
import { join } from 'node:path';
// Plain .mjs check script (not part of the tsc projects).
import { parseEnvText, readEnvFile } from './env-file.mjs';

describe('env file parser', () => {
  it('reads assignments and skips comments and blank lines', () => {
    expect(parseEnvText('# c\n\nA=1\r\nB = "two words"\n# C=3\n')).toEqual({ A: '1', B: 'two words' });
  });

  it('refuses a line that is not KEY=value', () => {
    expect(() => parseEnvText('just text')).toThrow(/KEY=value/);
    expect(() => parseEnvText('1BAD=x')).toThrow(/Bad variable name/);
  });

  it('parses the committed .env.example, whose values are all safe defaults', () => {
    const vars = readEnvFile(join(__dirname, '..', '..', '.env.example')) as Record<string, string>;
    expect(Object.keys(vars).length).toBeGreaterThan(0);
    for (const [key, value] of Object.entries(vars)) {
      // Feature flags default off; secrets are left empty.
      expect(value === '0' || value === '', `${key} should be 0 or empty in the example`).toBe(true);
    }
  });
});
