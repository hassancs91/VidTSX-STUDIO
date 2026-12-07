// T100: the row shows a plain message; the stack stays in the log.
import { describe, it, expect } from 'vitest';
import { plainRenderError } from './plain-render-error';

describe('plainRenderError', () => {
  it('keeps a known engine message as it is', () => {
    expect(plainRenderError('Could not find composition with ID Intro. Available: Main')).toBe('Could not find composition with ID Intro. Available: Main');
  });

  it('drops the stack trace and the error class from a composition error', () => {
    const raw = "TypeError: Cannot read properties of undefined (reading 'map')\n    at Shot (http://localhost:3100/bundle.js:120:17)";
    const msg = plainRenderError(raw);
    expect(msg).not.toMatch(/\n|\bat Shot\b|TypeError/);
    expect(msg).toContain("Cannot read properties of undefined (reading 'map')");
    expect(msg).toMatch(/try again/);
  });

  it('gives a plain message for an empty or stack-only error', () => {
    expect(plainRenderError('')).toBe('The render failed. See the log for details.');
    expect(plainRenderError(undefined)).toBe('The render failed. See the log for details.');
    expect(plainRenderError('    at x (y.js:1:1)')).toBe('The render failed. See the log for details.');
  });

  it('cuts a very long first line', () => {
    expect(plainRenderError('x'.repeat(1000)).length).toBeLessThanOrEqual(240);
  });
});
