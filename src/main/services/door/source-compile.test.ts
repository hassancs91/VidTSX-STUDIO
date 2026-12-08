import { describe, expect, it } from 'vitest';
import { compileSource } from './source-compile';

describe('compileSource', () => {
  it('passes valid TSX', async () => {
    expect(await compileSource("import React from 'react';\nexport default () => <div style={{ color: 'red' }}>hi</div>;\n")).toEqual({ ok: true });
  });

  it("returns the compiler's first error with its place, not a stack", async () => {
    const r = await compileSource('export default () => <div>\nconst x = ;\n');
    expect(r.ok).toBe(false);
    if (r.ok) return;
    expect(r.error).toMatch(/^The source does not compile: .+ \(line \d+, column \d+\)$/);
    expect(r.error).not.toMatch(/\n\s+at /);
  });
});
