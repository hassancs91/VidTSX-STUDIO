// The message a failed render shows on its Queue row (T100). The engine's own
// text (Remotion, the bundler, the composition's code) can carry a stack trace;
// the row gets its useful first line only, the log keeps the whole text.

const MAX_LENGTH = 240;
const STACK_LINE = /^\s*at\s/;
const ERROR_PREFIX = /^(?:Uncaught\s+)?[A-Za-z]*Error:\s*/;

export function plainRenderError(raw: string | undefined): string {
  const lines = (raw ?? '').split(/\r?\n/);
  const hadStack = lines.some((l) => STACK_LINE.test(l));
  const first = lines.map((l) => l.trim()).find((l) => l.length > 0 && !STACK_LINE.test(l)) ?? '';
  let message = first.replace(ERROR_PREFIX, '').trim();
  if (!message) return 'The render failed. See the log for details.';
  if (message.length > MAX_LENGTH) message = `${message.slice(0, MAX_LENGTH - 1).trimEnd()}…`;
  if (!hadStack) return message;
  const sentence = /[.!?…]$/.test(message) ? message : `${message}.`;
  return `The composition stopped with an error: ${sentence} Fix it and try again; the log has the full error.`;
}
