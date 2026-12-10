import { describe, expect, it } from 'vitest';
// Plain .mjs check script (not part of the tsc projects).
import { advisoryId, seriousAdvisories, splitByAllowlist } from './audit-filter.mjs';

const report = {
  vulnerabilities: {
    tar: {
      via: [
        { url: 'https://github.com/advisories/GHSA-aaaa-bbbb-cccc', severity: 'critical', title: 'bad tar', name: 'tar' },
        { url: 'https://github.com/advisories/GHSA-low0-0000-0000', severity: 'moderate', title: 'meh', name: 'tar' },
      ],
    },
    express: { via: ['body-parser'] },
    'body-parser': {
      via: [{ url: 'https://github.com/advisories/GHSA-dddd-eeee-ffff', severity: 'high', title: 'dos', name: 'body-parser' }],
    },
  },
};

describe('dependency scan filter', () => {
  it('keeps only high and critical advisories, once each', () => {
    const found = seriousAdvisories(report);
    expect(found.map((f: { id: string }) => f.id)).toEqual(['GHSA-aaaa-bbbb-cccc', 'GHSA-dddd-eeee-ffff']);
  });

  it('fails a serious advisory that is not allowlisted, ignores one that is', () => {
    const found = seriousAdvisories(report);
    const { blocking, ignored, stale } = splitByAllowlist(found, [
      { id: 'GHSA-dddd-eeee-ffff', reason: 'test' },
      { id: 'GHSA-gone-gone-gone', reason: 'fixed already' },
    ]);
    expect(blocking.map((f: { id: string }) => f.id)).toEqual(['GHSA-aaaa-bbbb-cccc']);
    expect(ignored.map((f: { id: string }) => f.id)).toEqual(['GHSA-dddd-eeee-ffff']);
    expect(stale.map((s: { id: string }) => s.id)).toEqual(['GHSA-gone-gone-gone']);
  });

  it('rejects output that is not an npm audit report', () => {
    expect(() => seriousAdvisories({ error: 'ENOTFOUND' })).toThrow(/vulnerabilities/);
  });

  it('reads the advisory id from its url', () => {
    expect(advisoryId('https://github.com/advisories/GHSA-1234-5678-9abc')).toBe('GHSA-1234-5678-9abc');
  });
});
