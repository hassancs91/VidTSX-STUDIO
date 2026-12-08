// Compiles TSX source sent through the door (T30) and returns the compiler's
// first error in one line with its place, never a stack trace.

import * as esbuild from 'esbuild';

export type CompileCheck = { ok: true } | { ok: false; error: string };

/** The first esbuild error of a failed build or transform, in one plain line. */
export function firstCompileError(err: unknown): string {
  const first = (err as Partial<esbuild.TransformFailure> | undefined)?.errors?.[0];
  if (!first) return 'The source does not compile.';
  const place = first.location ? ` (line ${first.location.line}, column ${first.location.column + 1})` : '';
  return `The source does not compile: ${first.text.slice(0, 300)}${place}`;
}

export async function compileSource(code: string): Promise<CompileCheck> {
  try {
    await esbuild.transform(code, { loader: 'tsx', jsx: 'automatic', logLevel: 'silent' });
    return { ok: true };
  } catch (err) {
    return { ok: false, error: firstCompileError(err) };
  }
}
