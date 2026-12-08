import { describe, expect, it } from 'vitest';
import { bearerToken, newDoorToken, tokensMatch } from './door-token';

describe('door token', () => {
  it('is long, URL-safe and different every time', () => {
    const a = newDoorToken();
    expect(a).toMatch(/^[A-Za-z0-9_-]{43}$/);
    expect(newDoorToken()).not.toBe(a);
  });
  it('matches only the same token', () => {
    const t = newDoorToken();
    expect(tokensMatch(t, t)).toBe(true);
    expect(tokensMatch(t.slice(1), t)).toBe(false);
    expect(tokensMatch('', t)).toBe(false);
    expect(tokensMatch(t, '')).toBe(false);
  });
  it('reads a Bearer header only', () => {
    expect(bearerToken('Bearer abc')).toBe('abc');
    expect(bearerToken('bearer abc ')).toBe('abc');
    expect(bearerToken('Basic abc')).toBe('');
    expect(bearerToken(undefined)).toBe('');
    expect(bearerToken('Bearer a b')).toBe('');
  });
});
