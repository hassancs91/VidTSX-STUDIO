import { describe, it, expect } from 'vitest';
import { assistantErrorCategory, loggableErrorText, plainApiErrorMessage, redactSecrets } from './claude-result-error';

describe('claude-result-error', () => {
  it('reads the error category of an SDK assistant message', () => {
    expect(assistantErrorCategory({ type: 'assistant', error: 'billing_error' })).toBe('billing_error');
    expect(assistantErrorCategory({ type: 'assistant' })).toBeNull();
    expect(assistantErrorCategory(null)).toBeNull();
  });

  it('gives a plain message for known categories and null otherwise', () => {
    expect(plainApiErrorMessage('billing_error')).toMatch(/no credit/);
    expect(plainApiErrorMessage('model_not_found')).toMatch(/Pick another model/);
    expect(plainApiErrorMessage('unknown')).toBeNull();
    expect(plainApiErrorMessage(null)).toBeNull();
  });

  it('removes keys and tokens from logged text', () => {
    const raw = 'API Error: 401 key sk-ant-api03-AbC_123-xyz Authorization: Bearer eyJhbGciOi.abc "x-api-key":"secret123"';
    const safe = redactSecrets(raw);
    expect(safe).not.toContain('AbC_123');
    expect(safe).not.toContain('eyJhbGciOi');
    expect(safe).not.toContain('secret123');
    expect(safe).toContain('API Error: 401');
  });

  it('trims, shortens and drops empty text', () => {
    expect(loggableErrorText('   ')).toBeUndefined();
    expect(loggableErrorText(undefined)).toBeUndefined();
    const long = loggableErrorText('x'.repeat(2000));
    expect(long?.length).toBe(501);
  });
});
