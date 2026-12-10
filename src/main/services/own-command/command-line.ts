// A command line as text, split into a program and its arguments with no
// shell (T36). Quotes group words ("two words" or 'two words'); nothing else
// is special: && | ; ` > < % $ stay plain text inside an argument, so one
// command can never start a second. The reverse direction quotes each
// argument for Windows' CreateProcess so the program reads back exactly the
// same list (the rules of CommandLineToArgvW and the C runtime).

export const MAX_COMMAND_LENGTH = 8000;
export const MAX_ARGS = 200;

export type SplitResult = { ok: true; argv: string[] } | { ok: false; error: string };

export function splitCommandLine(line: string): SplitResult {
  if (typeof line !== 'string' || line.trim() === '') return { ok: false, error: 'The command is empty.' };
  if (line.length > MAX_COMMAND_LENGTH) return { ok: false, error: `The command is longer than ${MAX_COMMAND_LENGTH} characters.` };
  // eslint-disable-next-line no-control-regex
  if (/[\u0000-\u0008\u000a-\u001f\u007f]/.test(line)) return { ok: false, error: 'The command holds a line break or a control character.' };
  const argv: string[] = [];
  let word = '';
  let inWord = false;
  let quote: '"' | "'" | null = null;
  for (const ch of line) {
    if (quote) {
      if (ch === quote) quote = null;
      else word += ch;
      continue;
    }
    if (ch === '"' || ch === "'") {
      quote = ch;
      inWord = true;
    } else if (ch === ' ' || ch === '\t') {
      if (inWord) argv.push(word);
      word = '';
      inWord = false;
    } else {
      word += ch;
      inWord = true;
    }
  }
  if (quote) return { ok: false, error: `The command has a ${quote} that is never closed.` };
  if (inWord) argv.push(word);
  if (argv.length > MAX_ARGS + 1) return { ok: false, error: `The command has more than ${MAX_ARGS} arguments.` };
  if (argv[0] === '') return { ok: false, error: 'The command has no program.' };
  return { ok: true, argv };
}

/** One argument quoted for CreateProcess (only when it needs it). */
export function quoteWindowsArg(arg: string): string {
  if (arg !== '' && !/[\s"]/.test(arg)) return arg;
  let out = '"';
  let slashes = 0;
  for (const ch of arg) {
    if (ch === '\\') {
      slashes++;
      continue;
    }
    if (ch === '"') {
      out += '\\'.repeat(slashes * 2 + 1) + '"';
    } else {
      out += '\\'.repeat(slashes) + ch;
    }
    slashes = 0;
  }
  return `${out}${'\\'.repeat(slashes * 2)}"`;
}

/** The arguments part of a CreateProcess command line (after the program). */
export function windowsArgs(args: readonly string[]): string {
  return args.map(quoteWindowsArg).join(' ');
}

/** How a command shows on the Queue screen and in the door's replies. */
export function displayCommandLine(program: string, args: readonly string[]): string {
  const show = (a: string) => (a === '' || /[\s"']/.test(a) ? `"${a.replace(/"/g, '\\"')}"` : a);
  return [show(program), ...args.map(show)].join(' ');
}
