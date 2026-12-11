/**
 * What the app logs and shows when the Claude Agent SDK ends a run on an API error.
 *
 * Why: Sentry STUDIO-6 (40 events) logged only `terminalReason: "api_error"` and a
 * null status, never the API's own text, so the cause could not be found. The SDK
 * marks the failed call on a synthetic assistant message (`error`, a category) whose
 * text, and the result's `result`, carry the API's message. Both are logged here,
 * with anything that looks like a key or token removed.
 */

/** The categories the SDK puts on an assistant message's `error` (sdk.d.ts SDKAssistantMessageError). */
const PLAIN_MESSAGES: Record<string, string> = {
  authentication_failed: 'Claude could not sign in. Sign in again from AI › Providers › Claude, or check your API key.',
  oauth_org_not_allowed: "This Claude account's organization does not allow this app. Use another account or an API key.",
  account_on_hold: 'Your Claude account is on hold. Check it on claude.ai, then try again.',
  verification_required: 'Your Claude account needs to be verified. Check it on claude.ai, then try again.',
  billing_error: 'Your Claude account has no credit or usage left. Check its billing, then try again.',
  rate_limit: 'Claude is limiting requests right now. Wait a minute, then try again.',
  overloaded: 'Claude is overloaded right now. Wait a minute, then try again.',
  model_not_found: 'The chosen Claude model is not available to this account. Pick another model in AI › Providers.',
  invalid_request: 'Claude refused the request. The details were saved to the log; try again, or pick another model.',
  server_error: "Claude's servers had an error. Try again in a minute.",
  cloud_credential_error: 'The cloud credentials for Claude did not work. Check them, then try again.',
};

const MAX_LOGGED_CHARS = 500;

/** The `error` category of an SDK assistant message, or null when it has none. */
export function assistantErrorCategory(message: unknown): string | null {
  if (typeof message !== 'object' || message === null) return null;
  const error = (message as { error?: unknown }).error;
  return typeof error === 'string' && error.length > 0 ? error : null;
}

/** A plain message for an SDK error category, or null when the category has none. */
export function plainApiErrorMessage(category: string | null): string | null {
  if (!category) return null;
  return PLAIN_MESSAGES[category] ?? null;
}

/** Remove API keys, OAuth tokens and bearer values from text bound for the log. */
export function redactSecrets(text: string): string {
  return text
    .replace(/sk-ant-[A-Za-z0-9_-]+/g, 'sk-ant-[redacted]')
    .replace(/\bBearer\s+[A-Za-z0-9._~+/=-]+/gi, 'Bearer [redacted]')
    .replace(/("?(?:x-api-key|api[_-]?key|authorization)"?\s*[:=]\s*"?)[^"\s,}]+/gi, '$1[redacted]');
}

/** Text from the SDK, made safe and short enough to log; undefined when empty. */
export function loggableErrorText(text: string | null | undefined): string | undefined {
  if (!text) return undefined;
  const trimmed = text.trim();
  if (!trimmed) return undefined;
  const safe = redactSecrets(trimmed);
  return safe.length > MAX_LOGGED_CHARS ? `${safe.slice(0, MAX_LOGGED_CHARS)}…` : safe;
}
