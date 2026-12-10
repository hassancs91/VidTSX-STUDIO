import { afterEach, describe, expect, it, vi } from 'vitest';
import { compileRefusal, compileSource, COMPILER_DID_NOT_RUN } from './source-compile';
import { logEngine } from '../../../logging/log-engine';

describe('compileSource', () => {
  afterEach(() => vi.restoreAllMocks());

  it('passes valid TSX', async () => {
    expect(await compileSource("import React from 'react';\nexport default () => <div style={{ color: 'red' }}>hi</div>;\n")).toEqual({ ok: true });
  });

  it("returns the compiler's first error with its place, not a stack", async () => {
    const r = await compileSource('export default () => <div>\nconst x = ;\n');
    expect(r.ok).toBe(false);
    if (r.ok) return;
    expect(r.error).toMatch(/^The source does not compile: .+ \(line \d+, column \d+\)$/);
    expect(r.error).not.toMatch(/\n\s+at /);
    expect(r.status).toBeUndefined();
  });

  it('logs a compiler that did not start and reports it as the app problem, not the source (T140)', () => {
    const logged = vi.spyOn(logEngine, 'error').mockImplementation(() => undefined);
    const cause = new Error('Cannot start service: Host version "0.25.0" does not match binary version "0.28.1"');
    const r = compileRefusal(cause, 'compile');
    expect(r).toEqual({ ok: false, error: COMPILER_DID_NOT_RUN, status: 500 });
    expect(r.error).not.toContain('does not compile');
    expect(logged).toHaveBeenCalledWith('Door', expect.stringContaining('other than the source'), cause, { step: 'compile' });
  });
});
