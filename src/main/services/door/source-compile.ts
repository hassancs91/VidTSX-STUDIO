// Compiles TSX source sent through the door (T30) and returns the compiler's
// first error in one line with its place, never a stack trace. A failure that
// is not about the source (the compiler did not start, T140) is logged with its
// real message and reported as the app's own problem (500), not a compile error.

import * as esbuild from 'esbuild';
import { logEngine } from '../../../logging/log-engine';

const log = logEngine.createLogger('Door');

export type CompileCheck = { ok: true } | { ok: false; error: string; status?: number };

export const COMPILER_DID_NOT_RUN =
  "The source could not be checked because the app's TSX compiler did not run. The details are in the app log.";

/** True for esbuild's own build/transform failure (it lists the source's errors). */
export function isCompileFailure(err: unknown): boolean {
  const errors = (err as Partial<esbuild.TransformFailure> | undefined)?.errors;
  return Array.isArray(errors) && errors.length > 0;
}

/** The first esbuild error of a failed build or transform, in one plain line. */
export function firstCompileError(err: unknown): string {
  const first = (err as Partial<esbuild.TransformFailure> | undefined)?.errors?.[0];
  if (!first) return 'The source does not compile.';
  const place = first.location ? ` (line ${first.location.line}, column ${first.location.column + 1})` : '';
  return `The source does not compile: ${first.text.slice(0, 300)}${place}`;
}

/** The refusal for a failed esbuild call: the source's own error (400), or,
 *  when esbuild failed for another reason, a logged app problem (500). */
export function compileRefusal(err: unknown, step: string): { ok: false; error: string; status?: number } {
  if (isCompileFailure(err)) return { ok: false, error: firstCompileError(err) };
  log.error('The TSX compiler failed for a reason other than the source', err, { step });
  return { ok: false, error: COMPILER_DID_NOT_RUN, status: 500 };
}

export async function compileSource(code: string): Promise<CompileCheck> {
  try {
    await esbuild.transform(code, { loader: 'tsx', jsx: 'automatic', logLevel: 'silent' });
    return { ok: true };
  } catch (err) {
    return compileRefusal(err, 'compile');
  }
}
