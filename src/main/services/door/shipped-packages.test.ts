import { describe, expect, it } from 'vitest';
import { readFileSync } from 'fs';
import path from 'path';
import { SHIPPED_PACKAGES, isShippedPackage, packageOf } from './shipped-packages';

describe('shipped packages', () => {
  it('lists only production dependencies of the app, so a render can resolve each', () => {
    const pkg = JSON.parse(readFileSync(path.join(process.cwd(), 'package.json'), 'utf8')) as { dependencies: Record<string, string> };
    const missing = SHIPPED_PACKAGES.filter((name) => !(name in pkg.dependencies));
    expect(missing).toEqual([]);
  });

  it('counts a subpath as its package and refuses others', () => {
    expect(packageOf('@remotion/transitions/fade')).toBe('@remotion/transitions');
    expect(packageOf('react/jsx-runtime')).toBe('react');
    expect(isShippedPackage('@remotion/transitions/fade')).toBe(true);
    expect(isShippedPackage('remotion')).toBe(true);
    expect(isShippedPackage('left-pad')).toBe(false);
    expect(isShippedPackage('express')).toBe(false);
    expect(isShippedPackage('@remotion/renderer')).toBe(false);
  });
});
