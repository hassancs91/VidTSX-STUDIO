// Pure JS tokenizer and literal-object reader for esbuild-compiled ESM modules.
// Reads `compositionConfig` values without `eval`, `new Function`, or regexes.

export type LiteralObjectResult =
  | { ok: true; value: Record<string, unknown> }
  | { ok: false; reason: string };

const IDENT_START = /[A-Za-z_$]/;
const IDENT_PART = /[A-Za-z0-9_$]/;
const REGEX_PREV_KEYWORDS = new Set([
  'return', 'throw', 'case', 'yield', 'await', 'typeof', 'void', 'delete',
  'in', 'instanceof', 'of', 'new', 'do', 'else',
]);
const DECL_KEYWORDS = new Set(['const', 'let', 'var']);
// Keywords that can NEVER appear at depth 0 inside a var/const/let initializer expression.
// (`function` and `class` CAN be expressions like `var a = function(){}, b = 1;`, so exclude them.)
const STMT_KEYWORDS = new Set([
  'export', 'import', 'if', 'for', 'while', 'switch', 'try', 'return',
]);

function isSpace(ch: string): boolean {
  return ch === ' ' || ch === '\t' || ch === '\r' || ch === '\n' || ch === '\f' || ch === '\v';
}

function skipWsAndComments(code: string, pos: number): number {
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

function readEscape(code: string, pos: number): { value: string; next: number } | null {
  if (pos >= code.length) return null;
  const ch = code[pos];
  switch (ch) {
    case 'n': return { value: '\n', next: pos + 1 };
    case 'r': return { value: '\r', next: pos + 1 };
    case 't': return { value: '\t', next: pos + 1 };
    case 'b': return { value: '\b', next: pos + 1 };
    case 'f': return { value: '\f', next: pos + 1 };
    case 'v': return { value: '\v', next: pos + 1 };
    case '0': return { value: '\0', next: pos + 1 };
    case '\\': return { value: '\\', next: pos + 1 };
    case "'": return { value: "'", next: pos + 1 };
    case '"': return { value: '"', next: pos + 1 };
    case '`': return { value: '`', next: pos + 1 };
    case '\n': return { value: '', next: pos + 1 };
    case '\r': return { value: '', next: code[pos + 1] === '\n' ? pos + 2 : pos + 1 };
    case 'x': {
      const hex = code.slice(pos + 1, pos + 3);
      if (!/^[0-9a-fA-F]{2}$/.test(hex)) return null;
      return { value: String.fromCharCode(parseInt(hex, 16)), next: pos + 3 };
    }
    case 'u': {
      if (code[pos + 1] === '{') {
        const end = code.indexOf('}', pos + 2);
        if (end === -1) return null;
        const hex = code.slice(pos + 2, end);
        if (!/^[0-9a-fA-F]+$/.test(hex)) return null;
        const cp = parseInt(hex, 16);
        if (cp > 0x10ffff) return null;
        return { value: String.fromCodePoint(cp), next: end + 1 };
      }
      const hex = code.slice(pos + 1, pos + 5);
      if (!/^[0-9a-fA-F]{4}$/.test(hex)) return null;
      return { value: String.fromCharCode(parseInt(hex, 16)), next: pos + 5 };
    }
    default:
      return { value: ch, next: pos + 1 };
  }
}

/** Read a single-, double-, or substitution-free backtick string literal. */
function readStringLiteral(code: string, start: number): { value: string; next: number } | null {
  const quote = code[start];
  if (quote !== '"' && quote !== "'" && quote !== '`') return null;
  let i = start + 1;
  let out = '';
  const len = code.length;
  while (i < len) {
    const ch = code[i];
    if (ch === quote) return { value: out, next: i + 1 };
    if (ch === '\\') {
      const esc = readEscape(code, i + 1);
      if (!esc) return null;
      out += esc.value;
      i = esc.next;
      continue;
    }
    if (quote === '`' && ch === '$' && code[i + 1] === '{') {
      // Template literal with an interpolation is not a static literal.
      return null;
    }
    if (quote !== '`' && (ch === '\n' || ch === '\r')) return null;
    out += ch;
    i += 1;
  }
  return null;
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
function skipBalanced(code: string, start: number, open: string, close: string): number {
  let depth = 1;
  let i = start + 1;
  let canRegex = true;
  const len = code.length;
  while (i < len && depth > 0) {
    const ch = code[i];
    if (isSpace(ch)) {
      i += 1;
      continue;
    }
    if (ch === '/' && code[i + 1] === '/') {
      i = skipWsAndComments(code, i);
      continue;
    }
    if (ch === '/' && code[i + 1] === '*') {
      i = skipWsAndComments(code, i);
      continue;
    }
    if (ch === '"' || ch === "'") {
      i = skipQuotedString(code, i);
      canRegex = false;
      continue;
    }
    if (ch === '`') {
      i = skipTemplateLiteral(code, i);
      canRegex = false;
      continue;
    }
    if (ch === '/' && canRegex) {
      i = skipRegexLiteral(code, i);
      canRegex = false;
      continue;
    }
    if (IDENT_START.test(ch)) {
      const wordStart = i;
      while (i < len && IDENT_PART.test(code[i])) i += 1;
      canRegex = REGEX_PREV_KEYWORDS.has(code.slice(wordStart, i));
      continue;
    }
    if (ch === open) {
      depth += 1;
      canRegex = true;
      i += 1;
      continue;
    }
    if (ch === close) {
      depth -= 1;
      canRegex = false;
      i += 1;
      continue;
    }
    if ((ch === '+' && code[i + 1] === '+') || (ch === '-' && code[i + 1] === '-')) {
      canRegex = false;
      i += 2;
      continue;
    }
    canRegex = '([{,;:=?!&|^~+-*%<>'.includes(ch);
    i += 1;
  }
  return i;
}

function readIdentifier(code: string, start: number): { name: string; next: number } | null {
  if (start >= code.length || !IDENT_START.test(code[start])) return null;
  let i = start + 1;
  while (i < code.length && IDENT_PART.test(code[i])) i += 1;
  return { name: code.slice(start, i), next: i };
}

function readNumberLiteral(code: string, start: number): { value: number; next: number } | null {
  let i = start;
  let sign = 1;
  if (code[i] === '+' || code[i] === '-') {
    sign = code[i] === '-' ? -1 : 1;
    i = skipWsAndComments(code, i + 1);
  }
  const rest = code.slice(i);
  const match =
    /^(?:0[xX][0-9a-fA-F_]+|0[bB][01_]+|0[oO][0-7_]+|(?:\d[\d_]*(?:\.[\d_]*)?|\.\d[\d_]*)(?:[eE][+-]?\d[\d_]*)?)/.exec(
      rest,
    );
  if (!match) return null;
  const raw = match[0].replace(/_/g, '');
  const next = i + match[0].length;
  // Reject trailing identifier characters (e.g. BigInt `10n` or `12abc`).
  if (next < code.length && IDENT_PART.test(code[next])) return null;
  const num = Number(raw) * sign;
  if (!Number.isFinite(num)) return null;
  return { value: num, next };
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
      continue;
    }
    if (ch === '`') {
      i = skipTemplateLiteral(code, i);
      canRegex = false;
      afterDot = false;
      continue;
    }
    if (ch === '/' && canRegex) {
      i = skipRegexLiteral(code, i);
      canRegex = false;
      afterDot = false;
      continue;
    }
    if (ch === '{') {
      i = skipBalanced(code, i, '{', '}');
      canRegex = false;
      afterDot = false;
      expectBinding = false;
      continue;
    }
    if (ch === '[') {
      i = skipBalanced(code, i, '[', ']');
      canRegex = false;
      afterDot = false;
      expectBinding = false;
      continue;
    }
    if (ch === '(') {
      i = skipBalanced(code, i, '(', ')');
      canRegex = false;
      afterDot = false;
      expectBinding = false;
      continue;
    }
    if (ch === ';') {
      inDecl = false;
      expectBinding = false;
      canRegex = true;
      afterDot = false;
      i += 1;
      continue;
    }
    if (ch === ',' && inDecl) {
      expectBinding = true;
      canRegex = true;
      afterDot = false;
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
        i = ident.next;
        continue;
      }
      if (!afterDot && STMT_KEYWORDS.has(ident.name)) {
        inDecl = false;
        expectBinding = false;
        canRegex = REGEX_PREV_KEYWORDS.has(ident.name);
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
        continue;
      }
      canRegex = REGEX_PREV_KEYWORDS.has(ident.name);
      afterDot = false;
      i = ident.next;
      continue;
    }
    if ((ch === '+' && code[i + 1] === '+') || (ch === '-' && code[i + 1] === '-')) {
      canRegex = false;
      afterDot = false;
      i += 2;
      continue;
    }
    canRegex = '([{,;:=?!&|^~+-*%<>'.includes(ch);
    afterDot = ch === '.';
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
  const after = skipWsAndComments(code, ident.next);
  if (after >= code.length || code[after] === ';' || code[after] === ',' || code[after] === '\n') {
    return ident.name;
  }
  return null;
}

const SKIPPED_NESTED = Symbol('skipped-nested');

function readLiteralValue(
  code: string,
  start: number,
): { ok: true; value: unknown; next: number } | { ok: false; reason: string } {
  const pos = skipWsAndComments(code, start);
  if (pos >= code.length) return { ok: false, reason: 'Unexpected end of compositionConfig.' };
  const ch = code[pos];

  if (ch === '(') {
    const inner = readLiteralValue(code, pos + 1);
    if (!inner.ok) return inner;
    const close = skipWsAndComments(code, inner.next);
    if (code[close] !== ')') return { ok: false, reason: 'compositionConfig must use plain literal values.' };
    return { ok: true, value: inner.value, next: close + 1 };
  }

  if (ch === '"' || ch === "'" || ch === '`') {
    const str = readStringLiteral(code, pos);
    if (!str) return { ok: false, reason: 'compositionConfig strings must be plain literals.' };
    return { ok: true, value: str.value, next: str.next };
  }

  if (ch === '{') {
    return { ok: true, value: SKIPPED_NESTED, next: skipBalanced(code, pos, '{', '}') };
  }
  if (ch === '[') {
    return { ok: true, value: SKIPPED_NESTED, next: skipBalanced(code, pos, '[', ']') };
  }

  // esbuild minifySyntax turns `true` into `!0` and `false` into `!1`.
  if (ch === '!') {
    const afterBang = skipWsAndComments(code, pos + 1);
    const num = readNumberLiteral(code, afterBang);
    if (num && (num.value === 0 || num.value === 1)) {
      return { ok: true, value: num.value === 0, next: num.next };
    }
    return { ok: false, reason: 'compositionConfig must use plain literal values.' };
  }

  if (ch === '+' || ch === '-' || ch === '.' || (ch >= '0' && ch <= '9')) {
    const num = readNumberLiteral(code, pos);
    if (!num) return { ok: false, reason: 'compositionConfig numbers must be plain literals.' };
    return { ok: true, value: num.value, next: num.next };
  }

  const ident = readIdentifier(code, pos);
  if (ident) {
    if (ident.name === 'true') return { ok: true, value: true, next: ident.next };
    if (ident.name === 'false') return { ok: true, value: false, next: ident.next };
    if (ident.name === 'null') return { ok: true, value: null, next: ident.next };
    if (ident.name === 'undefined') return { ok: true, value: undefined, next: ident.next };
    // esbuild minifySyntax turns `undefined` into `void 0`.
    if (ident.name === 'void') {
      const afterVoid = skipWsAndComments(code, ident.next);
      const num = readNumberLiteral(code, afterVoid);
      if (num) return { ok: true, value: undefined, next: num.next };
    }
  }

  return { ok: false, reason: 'compositionConfig must use plain literal values.' };
}

/**
 * Parse a JS object literal starting at `start` (allowing optional outer parens).
 * Reads strings, numbers, booleans, null, undefined; skips nested objects/arrays.
 * Fails on spreads, computed keys, shorthand/methods, or non-literal expressions.
 */
export function readObjectLiteral(code: string, start: number): LiteralObjectResult {
  let i = skipWsAndComments(code, start);
  let parens = 0;
  while (code[i] === '(') {
    parens += 1;
    i = skipWsAndComments(code, i + 1);
  }
  if (code[i] !== '{') {
    return { ok: false, reason: 'compositionConfig must be a plain object literal.' };
  }
  i += 1;
  const result: Record<string, unknown> = {};

  while (i < code.length) {
    i = skipWsAndComments(code, i);
    if (code[i] === '}') {
      i += 1;
      for (let p = 0; p < parens; p += 1) {
        i = skipWsAndComments(code, i);
        if (code[i] !== ')') return { ok: false, reason: 'compositionConfig must be a plain object literal.' };
        i += 1;
      }
      return { ok: true, value: result };
    }

    if (code.slice(i, i + 3) === '...') {
      return { ok: false, reason: 'compositionConfig cannot use spread properties.' };
    }
    if (code[i] === '[') {
      return { ok: false, reason: 'compositionConfig cannot use computed property names.' };
    }

    let key: string;
    if (code[i] === '"' || code[i] === "'") {
      const str = readStringLiteral(code, i);
      if (!str) return { ok: false, reason: 'compositionConfig has an unreadable property name.' };
      key = str.value;
      i = str.next;
    } else if (IDENT_START.test(code[i])) {
      const ident = readIdentifier(code, i)!;
      key = ident.name;
      i = ident.next;
    } else if (code[i] >= '0' && code[i] <= '9') {
      const num = readNumberLiteral(code, i);
      if (!num) return { ok: false, reason: 'compositionConfig has an unreadable property name.' };
      key = String(num.value);
      i = num.next;
    } else {
      return { ok: false, reason: 'compositionConfig has an unreadable property.' };
    }

    i = skipWsAndComments(code, i);
    if (code[i] !== ':') {
      return { ok: false, reason: 'compositionConfig must use plain key: value literal properties.' };
    }
    i = skipWsAndComments(code, i + 1);

    const val = readLiteralValue(code, i);
    if (!val.ok) return val;
    i = skipWsAndComments(code, val.next);

    // Must end with `,` or `}` — any operator after the literal means an unfolded expression.
    if (code[i] !== ',' && code[i] !== '}') {
      return { ok: false, reason: 'compositionConfig must use plain literal values.' };
    }

    if (val.value !== SKIPPED_NESTED) {
      result[key] = val.value;
    }
    if (code[i] === ',') i += 1;
  }

  return { ok: false, reason: 'compositionConfig object was not closed.' };
}
