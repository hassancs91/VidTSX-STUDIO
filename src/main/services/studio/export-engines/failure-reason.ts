/**
 * The one line of a failure text a user can act on (X162).
 *
 * A failed ffmpeg run reports `ffmpeg exited with code N:` followed by its whole stderr: the
 * listing of every input, then the reason on the LAST line ("Error opening output files:
 * Permission denied"). An error shown to the user carries that last line only; the whole text
 * stays in the thrown error's `cause` and in the main log.
 */

/** Long enough for a path inside a sentence, short enough to read at a glance. */
const MAX_LENGTH = 300;

/**
 * The last non-empty line of `text`, trimmed, cut to `maxLength` characters (the last one an
 * ellipsis when it was cut). Empty when the text holds nothing but white space. A carriage
 * return alone ends a line too: ffmpeg writes its progress that way.
 */
export function lastFailureLine(text: string, maxLength: number = MAX_LENGTH): string {
  const lines = text
    .split(/\r\n|\r|\n/)
    .map((line) => line.trim())
    .filter((line) => line.length > 0);
  const last = lines.length > 0 ? lines[lines.length - 1] : '';
  return last.length > maxLength ? `${last.slice(0, maxLength - 1)}…` : last;
}
