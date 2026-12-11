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

  it('shows the failing line of ffmpeg\'s output, not its version banner (2026-12-09)', () => {
    const raw = [
      'ffmpeg version n7.1 Copyright (c) 2000-2024 the FFmpeg developers',
      '  built with gcc 10-win32 (GCC) 20220113',
      '  Stream #0:0: Video: mjpeg, yuvj420p(pc, bt470bg/unknown/unknown), 640x360',
      '[h264_nvenc @ 00000264f72d8440] Cannot load nvcuda.dll',
      '[vost#0:0/h264_nvenc @ 00000264f72b8700] Could not open encoder before EOF',
      'Conversion failed!',
    ].join('\r\n');
    const msg = plainRenderError(raw);
    expect(msg).toBe('ffmpeg could not make the video: h264_nvenc: Cannot load nvcuda.dll');
    expect(msg).not.toMatch(/ffmpeg version|Copyright/);
  });

  it('keeps an ffmpeg message plain and short when it names nothing', () => {
    expect(plainRenderError('ffmpeg version n7.1 Copyright (c) 2000-2024\n')).toBe('The render failed. See the log for details.');
    expect(plainRenderError(`ffmpeg version n7.1\n[x @ 0] Error ${'y'.repeat(500)}`).length).toBeLessThanOrEqual(240);
  });

  it('cuts a very long first line', () => {
    expect(plainRenderError('x'.repeat(1000)).length).toBeLessThanOrEqual(240);
  });
});
