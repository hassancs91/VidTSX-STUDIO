// Review T41 (worker 57), finding T139: "Rules every change follows" asks that
// an automated accessibility scan reports no serious problems, but nothing in
// `npm run check` runs one. No accessibility scanner is a dependency and no
// app test scans a screen, so a serious problem (an unnamed button, a field
// with no label, unreadable contrast) reaches the release unseen.
// Expected failure until T139 lands; then the mark is removed and it passes.
import { describe, expect, it } from 'vitest';
import { readFileSync, readdirSync } from 'node:fs';
import { join, resolve } from 'node:path';

const ROOT = resolve(__dirname, '..', '..');

describe('review T41: the check runs an automated accessibility scan', () => {
  it.fails('an accessibility scanner is installed and an app test runs it on the release screens', () => {
    const pkg = JSON.parse(readFileSync(join(ROOT, 'package.json'), 'utf8')) as {
      dependencies?: Record<string, string>;
      devDependencies?: Record<string, string>;
    };
    const deps = { ...pkg.dependencies, ...pkg.devDependencies };
    const scanner = Object.keys(deps).find((d) => d === 'axe-core' || d === '@axe-core/playwright');
    expect(scanner, 'no accessibility scanner in package.json').toBeDefined();

    const specs = readdirSync(join(ROOT, 'e2e')).filter((f) => f.endsWith('.spec.ts'));
    const scanning = specs.filter((f) => /AxeBuilder|axe\.run\(/.test(readFileSync(join(ROOT, 'e2e', f), 'utf8')));
    expect(scanning.length, 'no app test runs the scanner').toBeGreaterThan(0);
  });
});
