// Review T41 (worker 57), finding T139: "Rules every change follows" asks that
// an automated accessibility scan reports no serious problems, but nothing in
// `npm run check` runs one. No accessibility scanner is a dependency and no
// app test scans a screen, so a serious problem (an unnamed button, a field
// with no label, unreadable contrast) reaches the release unseen.
// T139 landed (e2e/a11y-scan.spec.ts); the expected-failure mark is removed.
import { describe, expect, it } from 'vitest';
import { readFileSync, readdirSync } from 'node:fs';
import { join, resolve } from 'node:path';

const ROOT = resolve(__dirname, '..', '..');

describe('review T41: the check runs an automated accessibility scan', () => {
  it('an accessibility scanner is installed and an app test runs it on the release screens', () => {
    const pkg = JSON.parse(readFileSync(join(ROOT, 'package.json'), 'utf8')) as {
      dependencies?: Record<string, string>;
      devDependencies?: Record<string, string>;
    };
    const deps = { ...pkg.dependencies, ...pkg.devDependencies };
    const scanner = Object.keys(deps).find((d) => d === 'axe-core' || d === '@axe-core/playwright');
    expect(scanner, 'no accessibility scanner in package.json').toBeDefined();

    // The scan itself is in a helper the specs share; it must really scan.
    const helper = readFileSync(join(ROOT, 'e2e', 'helpers', 'a11y.ts'), 'utf8');
    expect(helper, 'the scan helper does not run the scanner').toMatch(/new AxeBuilder\([\s\S]*\.analyze\(\)/);

    const specs = readdirSync(join(ROOT, 'e2e')).filter((f) => f.endsWith('.spec.ts'));
    const scanning = specs.filter((f) => /expect\(await seriousViolations\(/.test(readFileSync(join(ROOT, 'e2e', f), 'utf8')));
    expect(scanning.length, 'no app test runs the scanner').toBeGreaterThan(0);
  });
});
