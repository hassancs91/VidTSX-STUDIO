/**
 * Two rules for turning a log entry into a crash report: which errors are the
 * user's own provider setup (kept out of reports) and how a report is grouped.
 *
 * Why (Sentry list 2026-12-10, item 6):
 * - STUDIO-F ("Invalid API key") and STUDIO-E (OpenRouter 402, "requires at least
 *   $1.00 in balance") are the user's own keys and credit, not app faults.
 * - An error logged as a string has no stack of its own, so the report took the
 *   dispatcher's stack and unrelated errors merged into one issue (STUDIO-A).
 *
 * Pure (no electron import) so it is unit-tested in plain Node.
 */
import type { LogEntry } from '../../logging/log-types';

const USER_SETUP_STATUSES = new Set([401, 402, 403]);
const USER_SETUP_CATEGORIES = new Set([
  'authentication_failed', 'billing_error', 'oauth_org_not_allowed', 'account_on_hold', 'verification_required',
]);
const USER_SETUP_TEXT = [
  /invalid (?:api|x-api)[ -]?key/i,
  /incorrect api key/i,
  /expired session/i,
  /requires at least \$\d/i,
  /insufficient (?:credits?|balance|funds|quota)/i,
  /credit balance is too low/i,
  /exceeded your current quota/i,
  /payment required/i,
];
const STATUS_KEYS = ['status', 'statusCode', 'httpStatus', 'apiErrorStatus'];

/** True when the entry is a provider refusing the user's own key, credit or account. */
export function isUserProviderSetupError(entry: LogEntry): boolean {
  const ctx = entry.context ?? {};
  for (const key of STATUS_KEYS) {
    const v = ctx[key];
    if (typeof v === 'number' && USER_SETUP_STATUSES.has(v)) return true;
  }
  if (typeof ctx.apiErrorCategory === 'string' && USER_SETUP_CATEGORIES.has(ctx.apiErrorCategory)) return true;
  const text = [entry.message, entry.error?.message ?? ''].join('\n');
  return USER_SETUP_TEXT.some((re) => re.test(text));
}

/** The variable parts of an error text (urls, paths, quoted names, numbers) made constant. */
export function normalizeForGrouping(text: string): string {
  return (text.split(/\r?\n/)[0] ?? '')
    .replace(/https?:\/\/\S+/g, '<url>')
    .replace(/[A-Za-z]:[\\/][^\s'"]*/g, '<path>')
    .replace(/(?:^|\s)\/[^\s'"]+/g, ' <path>')
    .replace(/(["'`])[^"'`]{0,200}\1/g, '<q>')
    .replace(/\b[0-9a-f]{8,}\b/gi, '<hex>')
    .replace(/\d+/g, '<n>')
    .trim()
    .slice(0, 160);
}

/** The report's grouping key: logger module + log message + error type + error text shape. */
export function logEntryFingerprint(entry: LogEntry): string[] {
  return [
    entry.module,
    normalizeForGrouping(entry.message),
    entry.error?.name ?? 'message',
    normalizeForGrouping(entry.error?.message ?? ''),
  ];
}
