/**
 * Checks the download engine runs on a response and on a finished file, with the
 * plain messages the user sees when one fails.
 *
 * Why: a host that redirects to a web page (cdn.vidtsx.com 302'd to the GitHub repo
 * in Dec 2026) made the engine save that HTML page as the file and fail later with a
 * bare "Hash verification failed" (Sentry STUDIO-D). Refusing the page up front gives
 * a message that names the problem and lets the engine try the next mirror.
 */

export const WEB_PAGE_INSTEAD_OF_FILE =
  'The download server sent a web page instead of the file. Try again later; if it keeps happening, report it.';

export const HASH_MISMATCH =
  'The downloaded file does not match the expected file, so it was deleted. Try again; if it keeps happening, report it.';

/**
 * True when a response that should carry a file (one with a hash to check or an
 * archive to extract) is a web page instead.
 */
export function isWebPageInsteadOfFile(contentType: string | undefined, expectsFile: boolean): boolean {
  if (!expectsFile || !contentType) return false;
  const type = contentType.split(';')[0].trim().toLowerCase();
  return type === 'text/html' || type === 'application/xhtml+xml';
}
