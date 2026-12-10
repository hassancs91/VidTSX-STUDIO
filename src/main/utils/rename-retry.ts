import fs from 'fs/promises';

/** Codes Windows returns while another process holds the target (or the
 *  source) open: an antivirus scan, a search indexer, a sync client, a
 *  script polling the file. They clear by themselves once that read ends. */
const TRANSIENT_CODES = new Set(['EPERM', 'EBUSY', 'EACCES']);

/** True for an error a short wait can clear (Windows' lock codes). */
export function isTransientRenameError(err: unknown): boolean {
  const code = (err as NodeJS.ErrnoException | null)?.code;
  return typeof code === 'string' && TRANSIENT_CODES.has(code);
}

export interface RenameRetryOptions {
  /** Total tries, the first included (default 8; Infinity with `budgetMs`). */
  attempts?: number;
  /** Wait before try n+1 = baseDelayMs × n (default 50 → 1.4 s worst case). */
  baseDelayMs?: number;
  /** Cap on one wait (default: no cap). */
  maxDelayMs?: number;
  /** Time budget for all waits together (T144). When set, the retry stops
   *  once the next wait would end past it, whatever `attempts` allows. */
  budgetMs?: number;
  /** Test seam; defaults to `fs.rename`, read at call time. */
  renameImpl?: (from: string, to: string) => Promise<void>;
}

/**
 * `fs.rename` with a growing backoff on Windows' transient lock errors.
 * An atomic write (temp file, then rename over the target) fails outright on
 * Windows while any reader has the target open — B5 saw project.json saves
 * refused with EPERM by a 50 ms poller. Any other error (ENOENT, ENOSPC …)
 * is thrown at once, and the last lock error is thrown when tries (or the
 * time budget) run out.
 */
export async function renameWithRetry(from: string, to: string, options: RenameRetryOptions = {}): Promise<void> {
  const budgetMs = options.budgetMs;
  const attempts = Math.max(1, options.attempts ?? (budgetMs === undefined ? 8 : Infinity));
  const baseDelayMs = options.baseDelayMs ?? 50;
  const maxDelayMs = options.maxDelayMs ?? Infinity;
  const rename = options.renameImpl ?? ((a: string, b: string) => fs.rename(a, b));
  const started = Date.now();
  for (let attempt = 1; ; attempt += 1) {
    try {
      await rename(from, to);
      return;
    } catch (err) {
      if (!isTransientRenameError(err) || attempt >= attempts) throw err;
      const delay = Math.min(baseDelayMs * attempt, maxDelayMs);
      if (budgetMs !== undefined && Date.now() - started + delay > budgetMs) throw err;
      await new Promise((resolve) => setTimeout(resolve, delay));
    }
  }
}
