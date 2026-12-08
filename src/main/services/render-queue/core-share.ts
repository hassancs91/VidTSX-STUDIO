// How many cores a starting render may use (release-1.6 PLAN step 2, T14).
// "Cores to leave free" is the ceiling for all renders together: the cores
// that remain are shared evenly by the renders running, and each render gets
// the smaller of its own CPU setting and that share. Pure, so tested alone.

/** A render's own CPU setting as Remotion's `concurrency`: a count, a
 *  percentage string such as "50%", or null for Remotion's default. */
export type ConcurrencySetting = string | number | null | undefined;

/** Each running render's share of the cores left after `coresFree`, never under 1. */
export function coreShare(totalCores: number, coresFree: number, running: number): number {
  const usable = Math.max(1, totalCores - Math.max(0, coresFree));
  return Math.max(1, Math.floor(usable / Math.max(1, running)));
}

/**
 * The share a starting heavy render gets (T108). Shares are fixed when a
 * render starts, so the renders running together must never add up to more
 * than the cores left after `coresFree`:
 * - a normal start shares the usable cores by the lane's limit (or by the
 *   renders running, when more run) and takes at most what the others left;
 * - a forced start (Start now) takes what the others left, all of it when
 *   they are paused for it.
 * Never under 1 core, even when the others hold every usable core.
 */
export function startingShare(input: {
  totalCores: number;
  coresFree: number;
  heavyLimit: number;
  /** Heavy renders that will run together, this one included. */
  running: number;
  /** The shares of the other heavy renders that run (or will resume) beside it. */
  otherShares: number[];
  forced: boolean;
}): number {
  const usable = Math.max(1, input.totalCores - Math.max(0, input.coresFree));
  const left = usable - input.otherShares.reduce((a, b) => a + b, 0);
  const even = coreShare(input.totalCores, input.coresFree, Math.max(input.running, input.heavyLimit));
  return Math.max(1, input.forced ? left : Math.min(even, left));
}

/** The cores a setting asks for, resolved the way Remotion resolves it. */
export function ownCores(setting: ConcurrencySetting, totalCores: number): number {
  if (setting === null || setting === undefined) {
    // Remotion's default: half the cores, at most 8.
    return Math.round(Math.min(8, Math.max(1, totalCores / 2)));
  }
  if (typeof setting === 'number') return Math.max(1, Math.min(totalCores, Math.floor(setting)));
  const percent = /^(\d+(?:\.\d+)?)%$/.exec(setting.trim());
  if (!percent) return Math.max(1, Math.round(Math.min(8, totalCores / 2)));
  return Math.max(1, Math.min(totalCores, Math.floor((Number(percent[1]) / 100) * totalCores)));
}

/** The concurrency to hand Remotion: the smaller of the job's own setting
 *  and its share. With no share given, the setting is passed unchanged. */
export function cappedConcurrency(setting: ConcurrencySetting, share: number | undefined, totalCores: number): ConcurrencySetting {
  if (share === undefined) return setting;
  return Math.min(ownCores(setting, totalCores), Math.max(1, share));
}
