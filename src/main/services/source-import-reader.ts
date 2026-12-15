// Reads the module specifiers a TSX or JS source really imports, from
// esbuild's parse of it: static (type-only ones excepted), bare, re-export,
// `import()` and `require()`, also inside `${...}`. Text that only looks like
// an import (a template literal, a string, a comment, JSX text) is never one.
// The rules about WHICH imports are allowed live with the callers.
//
// No other file is read. esbuild never bundles here: it compiles the one text it
// is given and looks nothing up, so it cannot search the disk. A bundling build
// does, for `import(`./parts/${n}.tsx`)`, from the folder the app was started in.
// (`esbuild.transform` would do too, but sends a text over 1 MB through a temp
// file, which is three times slower.)

import { randomBytes } from 'crypto';
import * as esbuild from 'esbuild';
import { init, parse } from 'es-module-lexer';
import { readLeadingString } from './leading-string';

export interface ReadImportsOptions {
  /** Default `tsx`; pack filters are plain `js`. */
  loader?: 'tsx' | 'js';
  /**
   * `preserve` (default) lists only what the author wrote. `automatic` also
   * lists the JSX runtime's import, which an `@jsxImportSource` comment can name.
   */
  jsx?: 'preserve' | 'automatic';
  /** esbuild `define` entries, for a caller that looks for other names in `output`. */
  define?: Record<string, string>;
}

export type ReadImportsResult =
  /**
   * In source order, then the paths only known once constant strings are joined.
   * A path put together at run time is listed when it starts as a file path,
   * with `*` for the rest: `./parts/*`.
   */
  | { ok: true; specifiers: string[]; exports: string[]; output: string }
  /** `cause` is esbuild's error: the source's own, or the compiler not running. */
  | { ok: false; cause: unknown };

/** Compiles one text, on its own. `bundle` stays off: see the top of this file. */
async function compileAlone(contents: string, loader: esbuild.Loader, options: esbuild.BuildOptions): Promise<string> {
  const result = await esbuild.build({
    ...options,
    stdin: { contents, loader, sourcefile: 'source.tsx' },
    bundle: false,
    write: false,
    // `browser` could settle NODE_ENV and skip the imports of a production-only
    // branch, which the render bundle takes.
    platform: 'neutral',
    charset: 'utf8',
    logLevel: 'silent',
    // Keep imports whose names go unused; only `import type` is dropped.
    tsconfigRaw: { compilerOptions: { verbatimModuleSyntax: true } },
  });
  return result.outputFiles?.[0]?.text ?? '';
}

const STARTS_AS_FILE = /^(?:[./\\]|[a-zA-Z]:[\\/])/;

/** The specifier at `position` (the start of a call's argument), null when it cannot be told. */
function specifierAt(code: string, position: number): string | null {
  const start = readLeadingString(code, position);
  if (!start) return null;
  if (start.whole) return start.text;
  return STARTS_AS_FILE.test(start.text) ? `${start.text}*` : null;
}

/**
 * Every import of a compiled text in which each real `require` call is
 * `<marker><number>(`; null for a call whose path cannot be told.
 */
function collectSpecifiers(code: string, marker: string): Array<string | null> {
  const found: Array<{ at: number; specifier: string | null }> = [];
  for (const entry of parse(code)[0]) {
    if (entry.d === -2) continue; // import.meta
    const isCall = entry.d >= 0;
    found.push({ at: entry.ss, specifier: isCall ? specifierAt(code, entry.s) : (entry.n ?? code.slice(entry.s, entry.e)) });
  }
  for (const call of code.matchAll(new RegExp(`${marker}\\d+\\(`, 'g'))) {
    found.push({ at: call.index, specifier: specifierAt(code, call.index + call[0].length) });
  }
  return found.sort((a, b) => a.at - b.at).map(({ specifier }) => specifier);
}

export async function readSourceImports(code: string, options: ReadImportsOptions = {}): Promise<ReadImportsResult> {
  const marker = `__vidtsx_require_${randomBytes(6).toString('hex')}_`;
  try {
    const output = await compile(code, options, marker);
    await init;
    // Most shots call neither: one pass over a text of several MB is enough.
    const [rawImports, rawExports] = parse(output);
    const exports = rawExports.map((e) => e.n);
    const hasCalls = output.includes(marker) || rawImports.some((entry) => entry.d >= 0);
    const readable = hasCalls ? await markRequires(await compile(code, options, 'require'), marker) : output;
    const asWritten = collectSpecifiers(readable, marker);
    // Joining only ADDS paths: it also drops branches behind a constant
    // (`const DEBUG = false; DEBUG && require('x')`), which the render bundle
    // follows. It is slow on a very long text, so only when a path is unknown.
    const joined = asWritten.includes(null) ? collectSpecifiers(await joinConstantStrings(readable), marker) : [];
    const known = new Set(asWritten);
    const specifiers = [...asWritten, ...joined.filter((specifier) => !known.has(specifier))];
    return { ok: true, specifiers: specifiers.filter((specifier) => specifier !== null), exports, output };
  } catch (cause) {
    return { ok: false, cause };
  }
}

/** The source as a plain JS module, with every real `require` named `requireName`. */
async function compile(code: string, options: ReadImportsOptions, requireName: string): Promise<string> {
  const automatic = options.jsx === 'automatic';
  // A `@jsxRuntime` comment would add an import the author did not write.
  const authored = automatic ? code : code.replaceAll('@jsxRuntime', '@jsx_untime');
  // As a module, or esbuild wraps it and `module` becomes a local name.
  const source = code.includes('module') && code.includes('require') ? `${authored}\nexport {};` : authored;
  return compileAlone(source, options.loader ?? 'tsx', {
    jsx: automatic ? 'automatic' : 'transform',
    // Writes `require(a ? 'x' : 'y')` as two calls with one path each.
    format: 'esm',
    logOverride: {
      // Both throw when they run; a bundling build refuses them.
      'assign-to-constant': 'error',
      'assign-to-import': 'error',
      // One warning per `require`, each with its whole line: thousands on one
      // long line are more than esbuild can send back, and it stops answering.
      'unsupported-require-call': 'silent',
    },
    define: { ...options.define, 'module.require': requireName, ...(requireName === 'require' ? {} : { require: requireName }) },
  });
}

/** Gives every real `require` a name of its own. esbuild tells it from text and from a local name. */
async function markRequires(code: string, marker: string): Promise<string> {
  const marked = await compileAlone(code, 'js', { define: { require: marker } });
  let count = 0;
  // Numbered, so that `a ? require('x') : require('y')` is not joined again below.
  return marked.replaceAll(marker, () => `${marker}${count++}`);
}

/** With constant strings joined (`${'a'}b`). Imports can go missing here: never the only text to read. */
function joinConstantStrings(code: string): Promise<string> {
  return compileAlone(code, 'js', { minifySyntax: true });
}
