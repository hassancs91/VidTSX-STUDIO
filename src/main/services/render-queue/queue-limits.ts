// The render queue's limits from Settings › Render queue (release-1.6 PLAN
// step 2, T14): how many heavy renders run at once and how many cores stay
// free. Checked here, in the main process, before anything is saved: a bad
// value gets a plain message and the old value stays.

export interface QueueLimits {
  /** Heavy renders running at once (default 1). */
  heavyAtOnce: number;
  /** Cores no render may use (default 2). */
  coresFree: number;
  /** Stills and builder probes at once, beside the heavy renders (default 2, T15). */
  lightAtOnce: number;
}

export const DEFAULT_QUEUE_LIMITS: QueueLimits = { heavyAtOnce: 1, coresFree: 2, lightAtOnce: 2 };
export const MAX_HEAVY_AT_ONCE = 8;
export const MAX_LIGHT_AT_ONCE = 8;

export type LimitsCheck = { ok: true; limits: QueueLimits } | { ok: false; error: string };

function wholeNumber(value: unknown): number | null {
  return typeof value === 'number' && Number.isInteger(value) ? value : null;
}

/** Apply a change to the current limits, or refuse it in plain words. */
export function checkLimitsChange(current: QueueLimits, change: unknown, totalCores: number): LimitsCheck {
  if (typeof change !== 'object' || change === null) return { ok: false, error: 'Nothing to change was sent.' };
  const next: QueueLimits = { ...current };
  const raw = change as Record<string, unknown>;
  if ('heavyAtOnce' in raw) {
    const n = wholeNumber(raw.heavyAtOnce);
    if (n === null || n < 1 || n > MAX_HEAVY_AT_ONCE) {
      return { ok: false, error: `Renders at once must be a whole number from 1 to ${MAX_HEAVY_AT_ONCE}.` };
    }
    next.heavyAtOnce = n;
  }
  if ('lightAtOnce' in raw) {
    const n = wholeNumber(raw.lightAtOnce);
    if (n === null || n < 1 || n > MAX_LIGHT_AT_ONCE) {
      return { ok: false, error: `Stills at once must be a whole number from 1 to ${MAX_LIGHT_AT_ONCE}.` };
    }
    next.lightAtOnce = n;
  }
  if ('coresFree' in raw) {
    const n = wholeNumber(raw.coresFree);
    const max = Math.max(0, totalCores - 1);
    if (n === null || n < 0 || n > max) {
      return { ok: false, error: `Cores to leave free must be a whole number from 0 to ${max} (this PC has ${totalCores}).` };
    }
    next.coresFree = n;
  }
  return { ok: true, limits: next };
}

/** Stored values read back; anything damaged falls back to the default. */
export function limitsFromStored(stored: Partial<Record<keyof QueueLimits, unknown>>, totalCores: number): QueueLimits {
  const heavy = wholeNumber(stored.heavyAtOnce);
  const free = wholeNumber(stored.coresFree);
  const light = wholeNumber(stored.lightAtOnce);
  return {
    lightAtOnce: light !== null && light >= 1 && light <= MAX_LIGHT_AT_ONCE ? light : DEFAULT_QUEUE_LIMITS.lightAtOnce,
    heavyAtOnce: heavy !== null && heavy >= 1 && heavy <= MAX_HEAVY_AT_ONCE ? heavy : DEFAULT_QUEUE_LIMITS.heavyAtOnce,
    coresFree: free !== null && free >= 0 && free <= Math.max(0, totalCores - 1) ? free : Math.min(DEFAULT_QUEUE_LIMITS.coresFree, Math.max(0, totalCores - 1)),
  };
}
