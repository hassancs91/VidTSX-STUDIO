import { describe, expect, it } from 'vitest';
import { toUserMessage, UNKNOWN_UPDATE_FAILURE } from './update-error-text';

describe('update failure words', () => {
  it('keeps the sentences for known failures', () => {
    expect(toUserMessage(new Error('getaddrinfo ENOTFOUND github.com'))).toMatch(/Check your internet connection/);
    expect(toUserMessage(new Error('sha512 checksum mismatch'))).toMatch(/integrity check/);
    expect(toUserMessage(new Error('EPERM: operation not permitted'))).toMatch(/Permission denied/);
  });

  it('gives a plain sentence, never the raw text, for an unknown failure', () => {
    const shown = toUserMessage(new Error('spawn D:/x/Setup.exe EBADF at Object.<anonymous>'));
    expect(shown).toBe(UNKNOWN_UPDATE_FAILURE);
    expect(toUserMessage('weird string')).toBe(UNKNOWN_UPDATE_FAILURE);
    expect(toUserMessage(undefined)).toBe(UNKNOWN_UPDATE_FAILURE);
  });
});
