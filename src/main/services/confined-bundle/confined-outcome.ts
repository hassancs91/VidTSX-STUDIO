// How a confined render ends (T127). A refused load does not always fail the
// render by itself (TSX can catch a refused fetch() and carry on), so any
// refusal recorded for the bundle fails the job, the half-made video is
// removed, and the message names what was refused. A render that failed on a
// refused load gets the same plain message instead of the engine's text.

import fs from 'fs/promises';
import { takeRefusals } from './confined-refusals';
import { confinedRefusalMessage, refusedTarget } from './confined-refusal-message';
import { logEngine } from '../../../logging/log-engine';

const log = logEngine.createLogger('ConfinedBundle');

/** The browser sends CSP reports on its own clock; give the last ones a moment to land. */
const REPORT_GRACE_MS = 400;

interface Outcome {
  success: boolean;
  outputPath?: string;
  error?: string;
}

const pause = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));

/** The job's outcome after checking what bundle `bundleId` was refused. */
export async function confinedOutcome<T extends Outcome>(bundleId: string, outcome: T, graceMs = REPORT_GRACE_MS): Promise<T> {
  if (graceMs > 0) await pause(graceMs);
  const reports = takeRefusals(bundleId);
  if (reports.length === 0 && outcome.success) return outcome;
  const target = refusedTarget(reports, outcome.error);
  if (!target) return outcome;
  log.warn('Outside TSX render stopped: it reached outside its own files', { bundleId, refused: reports, renderError: outcome.error });
  if (outcome.success && outcome.outputPath) await fs.rm(outcome.outputPath, { force: true }).catch(() => {});
  return { ...outcome, success: false, outputPath: undefined, error: confinedRefusalMessage(target) };
}
