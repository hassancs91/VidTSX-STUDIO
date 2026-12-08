// Turns updater and network failures into sentences a user can act on.
// Never returns the raw error (paths, error codes): callers log that (T118).

/** Shown for a failure the table below does not know. */
export const UNKNOWN_UPDATE_FAILURE = "The update couldn't be completed. Try again from Settings → Updates.";

/** Turns updater/network failures into sentences a non-technical user can act on. */
export function toUserMessage(error: unknown): string {
  const raw = error instanceof Error ? error.message : String(error);
  if (/ENOTFOUND|EAI_AGAIN|ENETUNREACH|ECONNREFUSED|ETIMEDOUT/i.test(raw)) {
    return "Couldn't reach the update server. Check your internet connection and try again.";
  }
  if (/404/.test(raw)) {
    return 'No published release was found for this build channel.';
  }
  if (/sha512|checksum|signature/i.test(raw)) {
    return 'The downloaded update failed its integrity check and was discarded. Try again.';
  }
  if (/EACCES|EPERM/i.test(raw)) {
    return 'Permission denied while writing the update. Try running the app again, or reinstall manually.';
  }
  return UNKNOWN_UPDATE_FAILURE;
}
