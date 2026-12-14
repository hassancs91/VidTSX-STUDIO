// Points a TSX source's imports of one module at another, leaving every other
// mention of that name (text on screen, a comment) as written. esbuild gives no
// positions, so each quoted mention gets its own marker, the marked source is
// parsed, and only the markers that came back as imports are replaced.
// (import-rewriter.ts does this job for compiled code; its lexer cannot read TSX.)

import { randomBytes } from 'crypto';
import { readSourceImports } from './source-import-reader';

const escapeRegExp = (text: string) => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/** Throws when the source does not parse: callers validate it first. */
export async function rewriteSourceSpecifier(code: string, from: string, to: string): Promise<string> {
  const mention = new RegExp(`(['"\`])${escapeRegExp(from)}\\1`, 'g');
  if (!mention.test(code)) return code;

  const nonce = randomBytes(6).toString('hex');
  const marker = (index: number) => `vidtsx-specifier-${nonce}-${index}`;
  let marked = 0;
  const read = await readSourceImports(code.replace(mention, (_all, quote: string) => `${quote}${marker(marked++)}${quote}`));
  if (!read.ok) throw read.cause;

  const imported = new Set(read.specifiers);
  let index = 0;
  return code.replace(mention, (all, quote: string) => (imported.has(marker(index++)) ? `${quote}${to}${quote}` : all));
}
