import { describe, it, expect, beforeEach } from 'vitest';
import { previewErrorLogLevel, resetPreviewErrorLog } from './preview-error-log';

const url = 'http://127.0.0.1:3200/modules/abc.js?v=2';

describe('previewErrorLogLevel (STUDIO-A)', () => {
  beforeEach(() => resetPreviewErrorLog());

  it('logs a composition-code error as a warning, once per minute', () => {
    expect(previewErrorLogLevel(url, 'UserComponent is not defined', 0)).toBe('warn');
    expect(previewErrorLogLevel(url, 'UserComponent is not defined', 1_000)).toBe('skip');
    expect(previewErrorLogLevel(url, 'UserComponent is not defined', 61_000)).toBe('warn');
  });

  it('keeps a failed module fetch as an error, and treats a new cache-buster as the same error', () => {
    const err = (t: number) => `Failed to fetch dynamically imported module: ${url}&t=${t}`;
    expect(previewErrorLogLevel(url, err(1), 0)).toBe('error');
    expect(previewErrorLogLevel('http://127.0.0.1:3200/modules/abc.js?v=3', err(2), 500)).toBe('skip');
  });

  it('logs a different message or module separately', () => {
    expect(previewErrorLogLevel(url, 'a', 0)).toBe('warn');
    expect(previewErrorLogLevel(url, 'b', 0)).toBe('warn');
    expect(previewErrorLogLevel('http://127.0.0.1:3200/modules/def.js', 'a', 0)).toBe('warn');
  });
});
