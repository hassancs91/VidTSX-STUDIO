import { describe, it, expect } from 'vitest';
import type { LogEntry } from '../../logging/log-types';
import { isUserProviderSetupError, logEntryFingerprint, normalizeForGrouping } from './crash-event-rules';

function entry(over: Partial<LogEntry>): LogEntry {
  return { level: 'error', message: 'Request failed', module: 'LLM', timestamp: '', process: 'main', ...over };
}

describe('isUserProviderSetupError', () => {
  it('flags a bad key, missing credit or refused account', () => {
    expect(isUserProviderSetupError(entry({ error: { name: 'LLMEngineError', message: 'Invalid API key or expired session. Check your settings.' } }))).toBe(true);
    expect(isUserProviderSetupError(entry({ error: { name: 'Error', message: 'This request requires at least $1.00 in balance' } }))).toBe(true);
    expect(isUserProviderSetupError(entry({ context: { status: 402 } }))).toBe(true);
    expect(isUserProviderSetupError(entry({ context: { apiErrorCategory: 'billing_error' } }))).toBe(true);
  });

  it('keeps real app errors', () => {
    expect(isUserProviderSetupError(entry({ error: { name: 'TypeError', message: "Cannot read properties of undefined (reading 'x')" } }))).toBe(false);
    expect(isUserProviderSetupError(entry({ context: { status: 500 } }))).toBe(false);
    expect(isUserProviderSetupError(entry({ context: { apiErrorCategory: 'invalid_request', status: '401' } }))).toBe(false);
  });
});

describe('logEntryFingerprint', () => {
  it('groups the same error with different urls, paths and numbers together', () => {
    const a = logEntryFingerprint(entry({ module: 'IsolatedPreview', message: 'Preview error', error: { name: 'Error', message: 'Failed to fetch dynamically imported module: http://127.0.0.1:3200/modules/abc.js?v=2' } }));
    const b = logEntryFingerprint(entry({ module: 'IsolatedPreview', message: 'Preview error', error: { name: 'Error', message: 'Failed to fetch dynamically imported module: http://127.0.0.1:3201/modules/def.js?v=9' } }));
    expect(a).toEqual(b);
  });

  it('splits different errors under the same log message', () => {
    const a = logEntryFingerprint(entry({ module: 'IsolatedPreview', message: 'Preview error', error: { name: 'Error', message: 'UserComponent is not defined' } }));
    const b = logEntryFingerprint(entry({ module: 'IsolatedPreview', message: 'Preview error', error: { name: 'Error', message: 'R3F: Style is not part of the THREE namespace!' } }));
    expect(a).not.toEqual(b);
  });

  it('removes paths with usernames from the key', () => {
    expect(normalizeForGrouping("ENOENT: no such file, access 'C:\\Users\\someone\\x\\v1.tsx'")).not.toContain('someone');
    expect(normalizeForGrouping('ENOENT at C:\\Users\\someone\\x\\v1.tsx')).toBe('ENOENT at <path>');
  });
});
