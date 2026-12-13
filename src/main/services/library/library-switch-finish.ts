// Finishes a library switch at app start, before anything uses the library.
// The setting changes last, so any failure leaves the old library in use.

import fs from 'fs/promises';
import path from 'path';
import { logEngine } from '../../../logging/log-engine';
import { isFolder } from './library-dir';
import { copyLibrary, readCopyMarker } from './library-copy';
import { LibraryCopyError, plainCopyError } from './library-copy-errors';
import { copyPaths } from './library-root-check';
import type { LibrarySwitchPlan, SwitchStore } from './library-switch-plan';

const log = logEngine.createLogger('LibrarySwitch');

export interface FinishDeps {
  store: SwitchStore;
  currentRoot(): string;
  setOverride(root: string | null): void;
}

const RETRY_CODES = new Set(['EBUSY', 'EPERM', 'EACCES']);
const NOT_EMPTY = 'The chosen folder is no longer empty, so nothing was put in it. Empty it, then continue.';

/** Virus scanners and the search indexer hold new files for a moment. */
async function withRetry(op: () => Promise<void>): Promise<void> {
  for (let attempt = 1; ; attempt += 1) {
    try {
      return await op();
    } catch (err) {
      if (attempt >= 10 || !RETRY_CODES.has((err as NodeJS.ErrnoException).code ?? '')) throw err;
      await new Promise((r) => setTimeout(r, 300));
    }
  }
}

/**
 * Give the finished copy its final name. `rmdir` only removes an empty folder
 * and the rename needs a free name, so nothing there can be overwritten.
 */
export async function placeCopy(staging: string, to: string): Promise<void> {
  let removed = false;
  try {
    await withRetry(() => fs.rmdir(to));
    removed = true;
  } catch (err) {
    const code = (err as NodeJS.ErrnoException).code ?? '';
    if (['ENOTEMPTY', 'EEXIST', 'ENOTDIR'].includes(code)) throw new LibraryCopyError(NOT_EMPTY, { cause: err });
    if (code !== 'ENOENT') throw err;
  }
  try {
    if (await fs.lstat(to).then(() => true, () => false)) throw new LibraryCopyError(NOT_EMPTY);
    await withRetry(() => fs.rename(staging, to));
  } catch (err) {
    if (removed) await fs.mkdir(to).catch(() => undefined);
    throw err;
  }
}

async function finishCopy(plan: LibrarySwitchPlan): Promise<void> {
  const { staging, journal } = copyPaths(plan.to);
  if (!isFolder(staging)) {
    // The last start stopped after the rename: only the setting is left.
    if ((await readCopyMarker(plan.to)) === plan.id) return;
    throw new LibraryCopyError("The copy can't be found. Check that its drive is connected, then continue.");
  }
  if (!isFolder(plan.from)) {
    throw new LibraryCopyError("The old library folder can't be found. Connect its drive, then continue.");
  }
  await copyLibrary({ from: plan.from, staging, journal, id: plan.id, settle: true });
  await placeCopy(staging, plan.to);
}

/** A switch that cannot finish must not stop the app opening: it reports through the store. */
export async function finishLibrarySwitch(deps: FinishDeps): Promise<void> {
  const plan = deps.store.getPlan();
  if (!plan) return;
  if (plan.status === 'copying') {
    // The app closed while copying. The user continues it from Settings.
    deps.store.setPlan({ ...plan, status: 'stopped', error: 'The Studio closed before the copy was done.' });
    return;
  }
  if (plan.status !== 'ready') return;
  try {
    if (path.relative(plan.from, deps.currentRoot()) !== '') {
      throw new LibraryCopyError('The library folder changed after this copy was made.');
    }
    if (plan.mode === 'copy') await finishCopy(plan);
    else if (!isFolder(plan.to)) throw new LibraryCopyError("The new folder can't be found, so the Studio kept the old one.");
    deps.setOverride(plan.override);
    deps.store.setPlan(null);
    deps.store.setOutcome({ ok: true, to: plan.to });
    log.info('Library folder switched', { mode: plan.mode, from: plan.from, to: plan.to });
  } catch (err) {
    const error = plainCopyError(err);
    log.error('Library folder switch did not finish; the old folder stays in use', err, { mode: plan.mode, to: plan.to });
    deps.store.setPlan(plan.mode === 'copy' ? { ...plan, status: 'stopped', error } : null);
    deps.store.setOutcome({ ok: false, to: plan.to, error });
    return;
  }
  if (plan.mode === 'copy') await fs.rm(copyPaths(plan.to).journal, { force: true }).catch(() => undefined);
}
