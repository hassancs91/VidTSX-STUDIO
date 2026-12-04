import { describe, expect, it } from 'vitest';
// Plain .mjs check scripts (not part of the tsc projects).
import { findSecrets, splitSecretFindings } from './secret-lint.mjs';
import { isRealEnvFile, looksBinary } from './git-sources.mjs';

// Built at runtime so this file itself never holds a token-shaped string.
const fakeGithubToken = ['ghp', '_', 'Zq7Xw2Lp9Rt4Vb8Nm3Kd6Hs1Jf5Gc0Ya2Ue7'].join('');

describe('secret scan', () => {
  it('finds a GitHub token and masks its value', async () => {
    const found = await findSecrets([{ label: 'a.ts', path: 'a.ts', content: `const t = "${fakeGithubToken}";\n` }]);
    expect(found).toHaveLength(1);
    expect(found[0].key).toMatch(/\|a\.ts$/);
    expect(found[0].line).toBe(1);
    expect(found[0].message).not.toContain(fakeGithubToken);
  });

  it('passes clean text', async () => {
    const found = await findSecrets([{ label: 'b.ts', path: 'b.ts', content: 'const apiKey = process.env.API_KEY;\n' }]);
    expect(found).toEqual([]);
  });

  it('ignores a finding only when its rule and path are allowlisted', async () => {
    const found = await findSecrets([
      { label: 'a.ts', path: 'a.ts', content: `x="${fakeGithubToken}"` },
      { label: 'c.ts', path: 'c.ts', content: `x="${fakeGithubToken}"` },
    ]);
    const { blocking, ignored } = splitSecretFindings(found, [{ key: found[0].key, reason: 'test' }]);
    expect(ignored.map((f: { label: string }) => f.label)).toEqual(['a.ts']);
    expect(blocking.map((f: { label: string }) => f.label)).toEqual(['c.ts']);
  });

  it('never opens a real env file, but does scan the example', () => {
    expect(isRealEnvFile('.env')).toBe(true);
    expect(isRealEnvFile('sub/.env.local')).toBe(true);
    expect(isRealEnvFile('.env.example')).toBe(false);
    expect(isRealEnvFile('src/env.ts')).toBe(false);
  });

  it('treats data with a NUL byte as binary', () => {
    expect(looksBinary(Buffer.from([65, 0, 66]))).toBe(true);
    expect(looksBinary(Buffer.from('plain text'))).toBe(false);
  });
});
