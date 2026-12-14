// Reads the string an expression starts with, in text printed by esbuild:
// all of './a', the './a/' of './a/' + n, the './a/' of `./a/${n}`.

export interface LeadingString {
  text: string;
  /** The string is the whole argument; false when more is added to it at run time. */
  whole: boolean;
}

const SKIPPED = /(?:\s|\(|\/\*[\s\S]*?\*\/|\/\/[^\n]*\n)*/y;
const AFTER_WHOLE = /(?:\s|\/\*[\s\S]*?\*\/|\/\/[^\n]*\n)*[),]/y;
const NAMED_ESCAPES: Record<string, string> = { n: '\n', r: '\r', t: '\t', b: '\b', f: '\f', v: '\v', '0': '\0', '\n': '' };
const ESCAPE = /\\(?:u\{([0-9a-fA-F]+)\}|u([0-9a-fA-F]{4})|x([0-9a-fA-F]{2})|([\s\S]))/g;

function unescapeText(raw: string): string {
  return raw.replace(ESCAPE, (_all, braced?: string, unicode?: string, hex?: string, char?: string) => {
    const digits = braced ?? unicode ?? hex;
    if (digits) return String.fromCodePoint(parseInt(digits, 16));
    return NAMED_ESCAPES[char!] ?? char!;
  });
}

/** Null when the expression at `position` does not start with a string. */
export function readLeadingString(code: string, position: number): LeadingString | null {
  SKIPPED.lastIndex = position;
  const start = position + (SKIPPED.exec(code)?.[0].length ?? 0);
  const quote = code[start];
  if (quote !== '"' && quote !== "'" && quote !== '`') return null;

  let end = start + 1;
  const atValue = () => quote === '`' && code.startsWith('${', end);
  while (end < code.length && code[end] !== quote && !atValue()) end += code[end] === '\\' ? 2 : 1;
  const text = unescapeText(code.slice(start + 1, end));
  if (code[end] !== quote) return { text, whole: false };

  AFTER_WHOLE.lastIndex = end + 1;
  return { text, whole: AFTER_WHOLE.test(code) };
}
