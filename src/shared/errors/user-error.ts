// Plain-wording error helpers (internal/plain-wording/PLAN.md phase P2).
//
// Errors thrown deep inside services carry paths, exit codes, and stack traces.
// Only `UserError` (and classes that extend it after their messages are checked)
// passes straight through to the screen; everything else maps either to a short
// table of common causes or to the caller's plain fallback sentence, while the
// full error goes to the log.

/** An error whose message was written for the user and may be shown as-is. */
export class UserError extends Error {
  readonly isUserError = true;

  constructor(message: string, options?: { cause?: unknown }) {
    super(message, options);
    this.name = 'UserError';
  }
}

export function isUserError(err: unknown): err is UserError {
  if (err instanceof UserError) return true;
  return (
    typeof err === 'object' &&
    err !== null &&
    (err as { isUserError?: unknown }).isUserError === true &&
    typeof (err as { message?: unknown }).message === 'string'
  );
}

const IPC_WRAPPER = /^Error invoking remote method '[^']+':\s*(?:(?:[A-Za-z]*Error):\s*)?/;

/** Removes Electron's "Error invoking remote method '...':" prefix from a renderer error string. */
export function stripIpcErrorWrapper(message: string): string {
  return message.replace(IPC_WRAPPER, '').trim();
}

/** Extracts a technical detail string for logs or the "Copy details" clipboard action. */
export function rawErrorMessage(err: unknown): string {
  if (err instanceof Error) {
    const base = stripIpcErrorWrapper(err.message);
    const code = typeof (err as NodeJS.ErrnoException).code === 'string'
      ? (err as NodeJS.ErrnoException).code
      : '';
    if (code && base && !base.includes(code)) return `${code}: ${base}`;
    return base || code || err.name;
  }
  if (typeof err === 'string') return stripIpcErrorWrapper(err);
  if (err === null || err === undefined) return '';
  try {
    return JSON.stringify(err);
  } catch {
    return String(err);
  }
}

const COMMON_CAUSES: ReadonlyArray<{
  codes?: readonly string[];
  statuses?: readonly number[];
  pattern?: RegExp;
  message: string;
}> = [
  {
    codes: ['ENOTFOUND', 'EAI_AGAIN', 'ENETUNREACH', 'ECONNREFUSED', 'ECONNRESET'],
    pattern: /\b(ENOTFOUND|EAI_AGAIN|ENETUNREACH|ECONNREFUSED|ECONNRESET|ERR_INTERNET_DISCONNECTED|ERR_NAME_NOT_RESOLVED|ERR_NETWORK_CHANGED)\b|fetch failed/i,
    message: "Couldn't connect. Check your internet connection and try again.",
  },
  {
    codes: ['ETIMEDOUT'],
    pattern: /\bETIMEDOUT\b|timed out/i,
    message: 'The request timed out. Try again.',
  },
  {
    codes: ['ENOSPC'],
    pattern: /\bENOSPC\b|no space left on device/i,
    message: 'Not enough free disk space. Free some space and try again.',
  },
  {
    codes: ['EBUSY', 'ETXTBSY'],
    pattern: /\b(EBUSY|ETXTBSY)\b|sharing violation/i,
    message: 'A file is in use by another program. Close it and try again.',
  },
  {
    codes: ['EACCES', 'EPERM', 'EROFS'],
    pattern: /\b(EACCES|EPERM|EROFS)\b|permission denied/i,
    message: "Permission denied. Check that the folder isn't protected or read-only.",
  },
  {
    codes: ['ENOENT'],
    pattern: /\bENOENT\b/i,
    message: "A needed file couldn't be found. It may have been moved or deleted.",
  },
  {
    statuses: [401],
    pattern: /(?:http(?:\s+status)?|status(?:\s+code)?)\s*[:=]?\s*401\b|\b401\s+unauthorized\b|invalid api key|invalid x-api-key|authentication failed|\bunauthorized\b/i,
    message: 'Your API key was refused. Check it in Settings.',
  },
  {
    statuses: [429],
    pattern: /(?:http(?:\s+status)?|status(?:\s+code)?)\s*[:=]?\s*429\b|\b429\s+too\s+many\s+requests\b|rate limit|too many requests/i,
    message: 'Too many requests. Wait a moment and try again.',
  },
];

function httpStatusOf(err: unknown): number | undefined {
  if (typeof err !== 'object' || err === null) return undefined;
  const candidate = (err as { status?: unknown; statusCode?: unknown }).status ??
    (err as { statusCode?: unknown }).statusCode;
  return typeof candidate === 'number' ? candidate : undefined;
}

/**
 * Turns any thrown value into a short plain sentence for the screen:
 * 1. `UserError` passes through verbatim.
 * 2. Common OS/network/auth causes map to one plain sentence.
 * 3. Everything else gets `fallback`.
 */
export function toUserMessage(err: unknown, fallback: string): string {
  if (isUserError(err)) {
    const trimmed = err.message.trim();
    if (trimmed) return trimmed;
  }

  const code =
    typeof err === 'object' && err !== null && typeof (err as NodeJS.ErrnoException).code === 'string'
      ? (err as NodeJS.ErrnoException).code
      : '';
  const status = httpStatusOf(err);
  const raw = rawErrorMessage(err);

  for (const entry of COMMON_CAUSES) {
    if (code && entry.codes?.includes(code)) return entry.message;
    if (status !== undefined && entry.statuses?.includes(status)) return entry.message;
    if (raw && entry.pattern?.test(raw)) return entry.message;
  }

  return fallback;
}

export interface ErrorLogger {
  error(message: string, error?: unknown, context?: Record<string, unknown>): void;
}

/**
 * Logs the full error and returns the plain user-facing message.
 * One-liner for IPC handlers replacing raw `err.message` returns.
 */
export function failWith(
  log: ErrorLogger,
  err: unknown,
  fallback: string,
  context?: Record<string, unknown>,
): string {
  log.error(fallback, err, context);
  return toUserMessage(err, fallback);
}
