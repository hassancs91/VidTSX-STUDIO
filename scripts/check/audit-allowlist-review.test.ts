import { describe, expect, it } from 'vitest';
// Plain .mjs check script (not part of the tsc projects).
import { splitByAllowlist } from './audit-filter.mjs';

/**
 * Review T05 finding (task T78): audit-allowlist.json records the package each
 * id was accepted for ("package": "tar"), but splitByAllowlist matches on the
 * id alone, so the same id reported for any other package is silently ignored.
 * An accepted risk must stay scoped to the package it was accepted for.
 */
describe('dependency scan allowlist scope (T78)', () => {
  it.fails('an allowlisted id reported for a different package still blocks', () => {
    const findings = [{ id: 'GHSA-23hp-3jrh-7fpw', pkg: 'not-tar', severity: 'critical', title: 'x' }];
    const allowlist = [{ id: 'GHSA-23hp-3jrh-7fpw', package: 'tar', reason: 'accepted for tar only' }];
    const { blocking } = splitByAllowlist(findings, allowlist);
    expect(blocking).toHaveLength(1);
  });
});
