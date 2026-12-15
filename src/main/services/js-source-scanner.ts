// Pure JS lexical scanner for esbuild-compiled ESM modules.
// Skips strings, templates, comments, regexes, and balanced blocks so top-level
// variable initializers can be located without `eval`, `new Function`, or regexes.

export const IDENT_START = /[A-Za-z_$]/;
export const IDENT_PART = /[A-Za-z0-9_$]/;

const REGEX_PREV_KEYWORDS = new Set([
  'return', 'throw', 'case', 'yield', 'await', 'typeof', 'void', 'delete',
  'in', 'instanceof', 'of', 'new', 'do', 'else',
]);
const PAREN_HEADER_KEYWORDS = new Set(['if', 'while', 'for', 'with']);
const DECL_KEYWORDS = new Set(['const', 'let', 'var']);
// Keywords that can NEVER appear at depth 0 inside a var/const/let initializer expression.
// (`function` and `class` CAN be expressions like `var a = function(){}, b = 1;`, so exclude them.)
const STMT_KEYWORDS = new Set([
  'export', 'import', 'if', 'for', 'while', 'switch', 'try', 'return',
]);
const REGEX_PREV_CHARS = '([{,;:=?!&|^~+-*/%<>';
const CONTINUATION_OPERATORS = '.[(?+-*/%&|^=!<>';

export function isSpace(ch: string): boolean {
  return ch === ' ' || ch === '\t' || ch === '\r' || ch === '\n' || ch === '\f' || ch === '\v';
}

export function skipWsAndComments(code: string, pos: number): number {
  let i = pos;
  const len = code.length;
  while (i < len) {
    if (isSpace(code[i])) {
      i += 1;
      continue;
    }
    if (code[i] === '/' && code[i + 1] === '/') {
      i += 2;
      while (i < len && code[i] !== '\n' && code[i] !== '\r') i += 1;
      continue;
    }
    if (code[i] === '/' && code[i + 1] === '*') {
      i += 2;
      while (i < len && !(code[i] === '*' && code[i + 1] === '/')) i += 1;
      i = i < len ? i + 2 : len;
      continue;
    }
    break;
  }
  return i;
}

export function readIdentifier(code: string, start: number): { name: string; next: number } | null {
  if (start >= code.length || !IDENT_START.test(code[start])) return null;
  let i = start + 1;
  while (i < code.length && IDENT_PART.test(code[i])) i += 1;
  return { name: code.slice(start, i), next: i };
}

/** Skip a string literal (single/double quote) when scanning unrelated code. */
function skipQuotedString(code: string, start: number): number {
  const quote = code[start];
  let i = start + 1;
  while (i < code.length) {
    if (code[i] === '\\') {
      i += 2;
      continue;
    }
    if (code[i] === quote) return i + 1;
    i += 1;
  }
  return code.length;
}

/** Skip a template literal, including balanced `${...}` expressions inside it. */
function skipTemplateLiteral(code: string, start: number): number {
  let i = start + 1;
  const len = code.length;
  while (i < len) {
    if (code[i] === '\\') {
      i += 2;
      continue;
    }
    if (code[i] === '`') return i + 1;
    if (code[i] === '$' && code[i + 1] === '{') {
      i = skipBalanced(code, i + 1, '{', '}');
      continue;
    }
    i += 1;
  }
  return len;
}

/** Skip a regex literal `/pattern/flags`. */
function skipRegexLiteral(code: string, start: number): number {
  let i = start + 1;
  let inClass = false;
  const len = code.length;
  while (i < len) {
    const ch = code[i];
    if (ch === '\\') {
      i += 2;
      continue;
    }
    if (ch === '[') inClass = true;
    else if (ch === ']') inClass = false;
    else if (ch === '/' && !inClass) {
      i += 1;
      while (i < len && IDENT_PART.test(code[i])) i += 1;
      return i;
    } else if (ch === '\n' || ch === '\r') {
      return i;
    }
    i += 1;
  }
  return len;
}

/** Skip from an opening delimiter (`{`, `[`, `(`) through its matching closer. */
export function skipBalanced(code: string, start: number, open: string, close: string): number {
  let depth = 1;
  let i = start + 1;
  let canRegex = true;
  let afterDot = false;
  let afterParenHeader = false;
  const parenHeaderStack: boolean[] = open === '(' ? [false] : [];
  const len = code.length;

  while (i < len && depth > 0) {
    const ch = code[i];
    if (isSpace(ch)) {
      i += 1;
      continue;
    }
    if (ch === '/' && (code[i + 1] === '/' || code[i + 1] === '*')) {
      i = skipWsAndComments(code, i);
      continue;
    }
    if (ch === '"' || ch === "'") {
      i = skipQuotedString(code, i);
      canRegex = false;
      afterDot = false;
      afterParenHeader = false;
      continue;
    }
    if (ch === '`') {
      i = skipTemplateLiteral(code, i);
      canRegex = false;
      afterDot = false;
      afterParenHeader = false;
      continue;
    }
    if (ch === '/' && canRegex) {
      i = skipRegexLiteral(code, i);
      canRegex = false;
      afterDot = false;
      afterParenHeader = false;
      continue;
    }
    if (IDENT_START.test(ch)) {
      const wordStart = i;
      while (i < len && IDENT_PART.test(code[i])) i += 1;
      const word = code.slice(wordStart, i);
      canRegex = !afterDot && REGEX_PREV_KEYWORDS.has(word);
      afterParenHeader = !afterDot && PAREN_HEADER_KEYWORDS.has(word);
      afterDot = false;
      continue;
    }
    if (ch === '(') {
      parenHeaderStack.push(afterParenHeader);
      afterParenHeader = false;
      afterDot = false;
      canRegex = true;
      if (open === '(') depth += 1;
      i += 1;
      continue;
    }
    if (ch === ')') {
      const wasHeader = parenHeaderStack.pop() ?? false;
      afterParenHeader = false;
      afterDot = false;
      canRegex = wasHeader;
      if (close === ')') depth -= 1;
      i += 1;
      continue;
    }
    if (ch === open) {
      depth += 1;
      canRegex = true;
      afterDot = false;
      afterParenHeader = false;
      i += 1;
      continue;
    }
    if (ch === close) {
      depth -= 1;
      canRegex = false;
      afterDot = false;
      afterParenHeader = false;
      i += 1;
      continue;
    }
    if ((ch === '+' && code[i + 1] === '+') || (ch === '-' && code[i + 1] === '-')) {
      canRegex = false;
      afterDot = false;
      afterParenHeader = false;
      i += 2;
      continue;
    }
    canRegex = REGEX_PREV_CHARS.includes(ch);
    afterDot = ch === '.';
    afterParenHeader = false;
    i += 1;
  }
  return i;
}

/**
 * Check whether an initializer expression ends cleanly at `afterClose`
 * (EOF, `;`, `,`, or a line break not followed by an expression continuation).
 */
export function isInitializerEnd(code: string, afterClose: number): boolean {
  let i = afterClose;
  let sawNewline = false;
  const len = code.length;
  while (i < len) {
    const ch = code[i];
    if (ch === '\n' || ch === '\r') {
      sawNewline = true;
      i += 1;
      continue;
    }
    if (isSpace(ch)) {
      i += 1;
      continue;
    }
    if (ch === '/' && code[i + 1] === '/') {
      i += 2;
      while (i < len && code[i] !== '\n' && code[i] !== '\r') i += 1;
      continue;
    }
    if (ch === '/' && code[i + 1] === '*') {
      i += 2;
      while (i < len && !(code[i] === '*' && code[i + 1] === '/')) {
        if (code[i] === '\n' || code[i] === '\r') sawNewline = true;
        i += 1;
      }
      i = i < len ? i + 2 : len;
      continue;
    }
    break;
  }
  if (i >= len || code[i] === ';' || code[i] === ',') return true;
  if (!sawNewline) return false;
  if (CONTINUATION_OPERATORS.includes(code[i])) return false;
  const nextIdent = readIdentifier(code, i);
  if (nextIdent && (nextIdent.name === 'in' || nextIdent.name === 'instanceof')) return false;
  return true;
}

/**
 * Find the start of the initializer expression (just after `=`) for a top-level
 * `const`/`let`/`var` binding named `localName`. Handles comma-separated declarators
 * produced by esbuild `minifySyntax: true` (`const a = 1, compositionConfig = {...};`).
 */
export function findTopLevelInitializer(code: string, localName: string): number | null {
  const len = code.length;
  let i = 0;
  let canRegex = true;
  let afterDot = false;
  let afterParenHeader = false;
  let inDecl = false;
  let expectBinding = false;

  while (i < len) {
    i = skipWsAndComments(code, i);
    if (i >= len) break;
    const ch = code[i];

    if (ch === '"' || ch === "'") {
      i = skipQuotedString(code, i);
      canRegex = false;
      afterDot = false;
      afterParenHeader = false;
      continue;
    }
    if (ch === '`') {
      i = skipTemplateLiteral(code, i);
      canRegex = false;
      afterDot = false;
      afterParenHeader = false;
      continue;
    }
    if (ch === '/' && canRegex) {
      i = skipRegexLiteral(code, i);
      canRegex = false;
      afterDot = false;
      afterParenHeader = false;
      continue;
    }
    if (ch === '{') {
      i = skipBalanced(code, i, '{', '}');
      canRegex = false;
      afterDot = false;
      afterParenHeader = false;
      expectBinding = false;
      continue;
    }
    if (ch === '[') {
      i = skipBalanced(code, i, '[', ']');
      canRegex = false;
      afterDot = false;
      afterParenHeader = false;
      expectBinding = false;
      continue;
    }
    if (ch === '(') {
      const regexAfterParen = afterParenHeader;
      i = skipBalanced(code, i, '(', ')');
      canRegex = regexAfterParen;
      afterDot = false;
      afterParenHeader = false;
      expectBinding = false;
      continue;
    }
    if (ch === ';') {
      inDecl = false;
      expectBinding = false;
      canRegex = true;
      afterDot = false;
      afterParenHeader = false;
      i += 1;
      continue;
    }
    if (ch === ',' && inDecl) {
      expectBinding = true;
      canRegex = true;
      afterDot = false;
      afterParenHeader = false;
      i += 1;
      continue;
    }
    if (IDENT_START.test(ch)) {
      const ident = readIdentifier(code, i)!;
      if (!afterDot && DECL_KEYWORDS.has(ident.name)) {
        inDecl = true;
        expectBinding = true;
        canRegex = true;
        afterDot = false;
        afterParenHeader = false;
        i = ident.next;
        continue;
      }
      if (!afterDot && STMT_KEYWORDS.has(ident.name)) {
        inDecl = false;
        expectBinding = false;
        canRegex = REGEX_PREV_KEYWORDS.has(ident.name);
        afterParenHeader = PAREN_HEADER_KEYWORDS.has(ident.name);
        afterDot = false;
        i = ident.next;
        continue;
      }
      if (inDecl && expectBinding) {
        expectBinding = false;
        const afterName = skipWsAndComments(code, ident.next);
        if (ident.name === localName && code[afterName] === '=' && code[afterName + 1] !== '=') {
          return skipWsAndComments(code, afterName + 1);
        }
        i = ident.next;
        canRegex = false;
        afterDot = false;
        afterParenHeader = false;
        continue;
      }
      canRegex = !afterDot && REGEX_PREV_KEYWORDS.has(ident.name);
      afterParenHeader = !afterDot && PAREN_HEADER_KEYWORDS.has(ident.name);
      afterDot = false;
      i = ident.next;
      continue;
    }
    if ((ch === '+' && code[i + 1] === '+') || (ch === '-' && code[i + 1] === '-')) {
      canRegex = false;
      afterDot = false;
      afterParenHeader = false;
      i += 2;
      continue;
    }
    canRegex = REGEX_PREV_CHARS.includes(ch);
    afterDot = ch === '.';
    afterParenHeader = false;
    i += 1;
  }

  return null;
}

/**
 * If a top-level binding is simply initialized to a single identifier
 * (e.g. esbuild's `var source_default = MyComp;`), return that identifier name.
 */
export function readSingleIdentifierAt(code: string, start: number): string | null {
  const pos = skipWsAndComments(code, start);
  const ident = readIdentifier(code, pos);
  if (!ident) return null;
  return isInitializerEnd(code, ident.next) ? ident.name : null;
}
