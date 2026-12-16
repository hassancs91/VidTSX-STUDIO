// Can this shot be exported? The ONE check behind the export's pre-flight and
// the early warning in the editor (internal/release-1.6.1/PLAN.md step 1), so the
// two always give the same answer: it compiles, its imports and its default
// export pass the shot rules, and its compositionConfig can be read.

import { logEngine } from '../../../logging/log-engine';
import { validateTsxCode } from '../../ipc/tsx-handlers';
import { readCompositionShape } from '../composition-config-parser';
import { hasCompiled } from '../tsx-transpiler';
import { checkShotSource, classifyShotSource } from '../source-lint';
import { codeErrorReason, describeShotRefusal, SHOT_CHECK_DID_NOT_RUN_REASON } from './shot-refusal-reason';

const log = logEngine.createLogger('ShotExportCheck');

export interface ShotExportCheck {
  /** Why export refuses the shot, in words for the screen. Null = it exports. */
  problem: string | null;
  /** False when the app itself could not check: not the shot's fault, so never kept. */
  checked: boolean;
}

function refuse(shot: string, problem: string, detail: string): ShotExportCheck {
  log.warn('Shot cannot be exported', { shot, detail });
  return { problem, checked: true };
}

function couldNotCheck(shot: string, detail: string): ShotExportCheck {
  log.error('Shot could not be checked for export', undefined, { shot, detail });
  return { problem: SHOT_CHECK_DID_NOT_RUN_REASON, checked: false };
}

/** `shot` names it in the log only. */
export async function checkShotForExport(source: string, shot: string): Promise<ShotExportCheck> {
  // The preview has just compiled this same text: compiling a bundled shot of
  // 2 MB again would cost 200 ms for the same answer.
  const transpile = hasCompiled(source) ? null : await validateTsxCode(source);
  if (transpile && !transpile.success) {
    const detail = transpile.error ?? 'transpile error';
    // Only an error in the source has a place in it.
    if (!transpile.errorLocation) return couldNotCheck(shot, detail);
    return refuse(shot, codeErrorReason(transpile.errorLocation.line), detail);
  }

  const lint = await checkShotSource(source);
  const detail = lint.errors.join(' ');
  if (lint.compilerFailed) return couldNotCheck(shot, detail);
  if (lint.unreadable) return refuse(shot, codeErrorReason(lint.errorLine), detail);
  const shape = await readCompositionShape(source);
  if (!lint.ok) {
    return refuse(shot, describeShotRefusal(await classifyShotSource(source), shape.hasConfig), detail);
  }

  if (shape.config === null) {
    return refuse(
      shot,
      describeShotRefusal({ packages: [], localFiles: [] }, false),
      shape.configError ?? 'compositionConfig could not be parsed.',
    );
  }
  return { problem: null, checked: true };
}
