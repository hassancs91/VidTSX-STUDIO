/**
 * Decides how a preview error is logged: once per minute per module and message,
 * and as a warning when the error comes from the composition's own code.
 *
 * Why: Sentry STUDIO-A (67 events) was one preview error logged again on every
 * webview reload, and most of them were bugs in generated composition code
 * ("UserComponent is not defined", an unknown R3F element), not app crashes.
 */

export type PreviewErrorLogLevel = 'error' | 'warn' | 'skip';

const REPEAT_WINDOW_MS = 60_000;
const MAX_KEYS = 200;
const lastLogged = new Map<string, number>();

/** Errors where the app failed to deliver the module, rather than the module's code failing. */
const APP_SIDE_ERRORS = [
  /Failed to fetch dynamically imported module/i,
  /Importing a module script failed/i,
  /error loading dynamically imported module/i,
];

/** Drop query strings (cache-busters change on every load) so repeats compare equal. */
function withoutQueries(text: string): string {
  return text.replace(/\?[^\s'"]*/g, '');
}

export function previewErrorLogLevel(moduleUrl: string, error: string, now: number = Date.now()): PreviewErrorLogLevel {
  const key = `${withoutQueries(moduleUrl)}|${withoutQueries(error)}`;
  const last = lastLogged.get(key);
  if (last !== undefined && now - last < REPEAT_WINDOW_MS) return 'skip';
  lastLogged.delete(key);
  lastLogged.set(key, now);
  if (lastLogged.size > MAX_KEYS) {
    const oldest = lastLogged.keys().next().value;
    if (oldest !== undefined) lastLogged.delete(oldest);
  }
  return APP_SIDE_ERRORS.some((re) => re.test(error)) ? 'error' : 'warn';
}

/** Test hook: forget what was logged. */
export function resetPreviewErrorLog(): void {
  lastLogged.clear();
}
