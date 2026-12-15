// The import rules of shared/ applied to a source: reads its real imports
// (source-import-reader.ts) and hands them to the pure rules. A source that
// cannot be read is refused with a plain message, never taken as "no imports".

import type { BuildFailure } from 'esbuild';
import { logEngine } from '../../logging/log-engine';
import { lintFilterSource } from '../../shared/studio/filter-lint';
import { classifyShotImport, type ShotImportClassification } from '../../shared/studio/shot-import';
import { lintShotSource, type ShotLintOptions, type ShotLintResult } from '../../shared/studio/shot-lint';
import { lintCreatorImports } from '../../shared/tsx-engine/creator-imports';
import { COMPILER_DID_NOT_RUN, firstCompileError, isCompileFailure } from './door/source-compile';
import { readSourceImports, type ReadImportsOptions } from './source-import-reader';

const log = logEngine.createLogger('SourceLint');

export interface SourceLintResult extends ShotLintResult {
  /** The imports could not be read: `errors` holds that one reason. */
  unreadable?: boolean;
  /** Where the unreadable source breaks, when the compiler says. */
  errorLine?: number;
  /** The compiler itself did not run: nothing is known about the source. */
  compilerFailed?: boolean;
}

async function lintWith(
  code: string,
  loader: ReadImportsOptions['loader'],
  rules: (specifiers: string[], exports: string[]) => string[],
): Promise<SourceLintResult> {
  const read = await readSourceImports(code, { loader });
  if (!read.ok) {
    if (isCompileFailure(read.cause)) {
      const errorLine = (read.cause as BuildFailure).errors[0].location?.line;
      return { ok: false, errors: [firstCompileError(read.cause)], unreadable: true, ...(errorLine ? { errorLine } : {}) };
    }
    log.error('The TSX compiler failed for a reason other than the source', read.cause);
    return { ok: false, errors: [COMPILER_DID_NOT_RUN], unreadable: true, compilerFailed: true };
  }
  const errors = rules(read.specifiers, read.exports);
  return { ok: errors.length === 0, errors };
}

/** The shot rules (react, remotion and the kit only, one file, default export, config). */
export function checkShotSource(code: string, options: ShotLintOptions = {}): Promise<SourceLintResult> {
  return lintWith(code, 'tsx', (specifiers, exports) => lintShotSource(specifiers, exports, options).errors);
}

/** The shot rules plus the Creator's package list, for a built composition. */
export function checkBuiltSource(code: string): Promise<SourceLintResult> {
  return lintWith(code, 'tsx', (specifiers, exports) => [
    ...lintShotSource(specifiers, exports).errors,
    ...lintCreatorImports(specifiers),
  ]);
}

/** The pack filter rules (a bundled `.js` with no imports at all). */
export function checkFilterSource(code: string): Promise<SourceLintResult> {
  return lintWith(code, 'js', (specifiers) => lintFilterSource(code, specifiers).errors);
}

/** Why a source failed the shot gate. One that cannot be read is never offered Convert. */
export async function classifyShotSource(
  code: string,
  gate: { syntaxError?: boolean } = {},
): Promise<ShotImportClassification> {
  const read = await readSourceImports(code);
  return classifyShotImport(
    read.ok ? read.specifiers : [],
    read.ok ? read.exports : [],
    { syntaxError: gate.syntaxError === true || !read.ok },
  );
}
