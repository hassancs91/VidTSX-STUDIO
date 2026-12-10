import fs from 'fs/promises';
import path from 'path';
import { randomUUID } from 'crypto';
import { isTransientRenameError, renameWithRetry } from './rename-retry';
import { logEngine } from '../../logging/log-engine';

const log = logEngine.createLogger('AtomicJsonWrite');

/** How long a locked target may hold up one save (T144). Windows' antivirus,
 *  the search indexer or a second writer of the same file can keep a rename
 *  refused for several hundred ms; 2 s covers that without hanging a save. */
export const ATOMIC_WRITE_BUDGET_MS = 2000;

export interface AtomicJsonWriteOptions {
  /** Time budget for the rename retries (default ATOMIC_WRITE_BUDGET_MS). */
  budgetMs?: number;
  /** Test seam for the rename; defaults to `fs.rename`. */
  renameImpl?: (from: string, to: string) => Promise<void>;
}

/** Thrown when a save could not replace its file; the old file is intact. */
export class AtomicWriteError extends Error {
  readonly code: string | undefined;
  constructor(file: string, cause: unknown) {
    const code = (cause as NodeJS.ErrnoException | null)?.code;
    const why = isTransientRenameError(cause) ? 'the file stayed locked by another program' : 'the disk refused the write';
    super(`Could not save ${path.basename(file)}: ${why}${code ? ` (${code})` : ''}. The previous version was kept.`);
    this.name = 'AtomicWriteError';
    this.code = code;
    this.cause = cause;
  }
}

/**
 * Write `value` as pretty JSON to `file` via its own temp file and a rename,
 * so a crash leaves the previous version intact and two writes of one file at
 * once never share a temp name. A rename refused by a lock is retried for up
 * to `budgetMs`; on final failure the temp file is removed, the failure is
 * logged with detail and an AtomicWriteError is thrown (no leftover temp, no
 * silent loss).
 */
export async function writeJsonFileAtomic(
  file: string,
  value: unknown,
  options: AtomicJsonWriteOptions = {},
): Promise<void> {
  await fs.mkdir(path.dirname(file), { recursive: true });
  const tmp = `${file}.${process.pid}.${randomUUID()}.tmp`;
  try {
    await fs.writeFile(tmp, JSON.stringify(value, null, 2), 'utf-8');
    await renameWithRetry(tmp, file, {
      budgetMs: options.budgetMs ?? ATOMIC_WRITE_BUDGET_MS,
      baseDelayMs: 25,
      maxDelayMs: 250,
      renameImpl: options.renameImpl,
    });
  } catch (err) {
    await fs.rm(tmp, { force: true }).catch(() => {});
    log.error('Atomic JSON write failed', {
      file,
      code: (err as NodeJS.ErrnoException | null)?.code,
      error: err instanceof Error ? err.message : String(err),
    });
    throw new AtomicWriteError(file, err);
  }
}
