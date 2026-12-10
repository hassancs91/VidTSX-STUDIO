// The door's token: 32 random bytes, URL-safe, compared in constant time.
// It is never logged (callers log only that a check failed).

import { randomBytes, timingSafeEqual, createHash } from 'crypto';

export function newDoorToken(): string {
  return randomBytes(32).toString('base64url');
}

/** Constant-time compare (hashes first so the lengths always match). */
export function tokensMatch(given: string, expected: string): boolean {
  if (!given || !expected) return false;
  const a = createHash('sha256').update(given, 'utf8').digest();
  const b = createHash('sha256').update(expected, 'utf8').digest();
  return timingSafeEqual(a, b);
}

/** The token in an `Authorization: Bearer <token>` header, or ''. */
export function bearerToken(header: string | undefined): string {
  if (!header) return '';
  const m = /^Bearer\s+(\S+)\s*$/i.exec(header);
  return m ? m[1] : '';
}
