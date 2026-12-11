// The message a failed render shows on its Queue row (T100). The engine's own
// text (Remotion, the bundler, the composition's code) can carry a stack trace;
// the row gets its useful first line only, the log keeps the whole text.
// ffmpeg's own output gets the line that names the failure instead: its first
// line is the version banner (ffmpeg-error-line.ts).

import { ffmpegErrorLine, isFfmpegLog } from './ffmpeg-error-line';

const MAX_LENGTH = 240;
const STACK_LINE = /^\s*at\s/;
const ERROR_PREFIX = /^(?:Uncaught\s+)?[A-Za-z]*Error:\s*/;

export function plainRenderError(raw: string | undefined): string {
  const lines = (raw ?? '').split(/\r?\n/);
  if (isFfmpegLog(lines)) {
    const cause = ffmpegErrorLine(lines);
    if (!cause) return 'The render failed. See the log for details.';
    const short = cause.length > MAX_LENGTH - 40 ? `${cause.slice(0, MAX_LENGTH - 41).trimEnd()}…` : cause;
    return `ffmpeg could not make the video: ${short}`;
  }
  const hadStack = lines.some((l) => STACK_LINE.test(l));
  const first = lines.map((l) => l.trim()).find((l) => l.length > 0 && !STACK_LINE.test(l)) ?? '';
  let message = first.replace(ERROR_PREFIX, '').trim();
  if (!message) return 'The render failed. See the log for details.';
  if (message.length > MAX_LENGTH) message = `${message.slice(0, MAX_LENGTH - 1).trimEnd()}…`;
  if (!hadStack) return message;
  const sentence = /[.!?…]$/.test(message) ? message : `${message}.`;
  return `The composition stopped with an error: ${sentence} Fix it and try again; the log has the full error.`;
}
