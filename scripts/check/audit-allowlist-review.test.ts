import { describe, expect, it } from 'vitest';
// Plain .mjs check script (not part of the tsc projects).
import { scanFailures, splitByAllowlist, validateAllowlist } from './audit-filter.mjs';

/**
 * Review T05 finding (task T78): audit-allowlist.json records the package each
 * id was accepted for ("package": "tar"), but splitByAllowlist matches on the
 * id alone, so the same id reported for any other package is silently ignored.
 * An accepted risk must stay scoped to the package it was accepted for.
 */
describe('dependency scan allowlist scope (T78)', () => {
  it('an allowlisted id reported for a different package still blocks', () => {
    const findings = [{ id: 'GHSA-23hp-3jrh-7fpw', pkg: 'not-tar', severity: 'critical', title: 'x' }];
    const allowlist = [{ id: 'GHSA-23hp-3jrh-7fpw', package: 'tar', reason: 'accepted for tar only' }];
    const { blocking } = splitByAllowlist(findings, allowlist);
    expect(blocking).toHaveLength(1);
  });

  it('an allowlisted id reported for its own package is ignored', () => {
    const findings = [{ id: 'GHSA-23hp-3jrh-7fpw', pkg: 'tar', severity: 'critical', title: 'x' }];
    const allowlist = [{ id: 'GHSA-23hp-3jrh-7fpw', package: 'tar', reason: 'accepted' }];
    const split = splitByAllowlist(findings, allowlist);
    expect(split.ignored).toHaveLength(1);
    expect(scanFailures(split)).toEqual([]);
  });

  it('a stale allowlist entry fails the scan with a line naming it', () => {
    const allowlist = [{ id: 'GHSA-23hp-3jrh-7fpw', package: 'tar', reason: 'accepted' }];
    const split = splitByAllowlist([], allowlist);
    const failures = scanFailures(split);
    expect(failures).toHaveLength(1);
    expect(failures[0]).toContain('GHSA-23hp-3jrh-7fpw');
    expect(failures[0]).toContain('tar');
  });

  it('an entry accepted for tar is stale when only another package reports the id', () => {
    const findings = [{ id: 'GHSA-23hp-3jrh-7fpw', pkg: 'not-tar', severity: 'critical', title: 'x' }];
    const allowlist = [{ id: 'GHSA-23hp-3jrh-7fpw', package: 'tar', reason: 'accepted' }];
    expect(splitByAllowlist(findings, allowlist).stale).toHaveLength(1);
  });

  it('rejects an allowlist entry without a package', () => {
    expect(() => validateAllowlist([{ id: 'GHSA-x', reason: 'r' }])).toThrow(/package/);
    expect(() => validateAllowlist({})).toThrow(/array/);
  });

  it('the real allowlist file is valid', async () => {
    const { readFileSync } = await import('node:fs');
    const { join } = await import('node:path');
    const file = JSON.parse(readFileSync(join(__dirname, 'audit-allowlist.json'), 'utf-8')) as { ignore: unknown };
    expect(validateAllowlist(file.ignore).length).toBeGreaterThan(0);
  });
});
