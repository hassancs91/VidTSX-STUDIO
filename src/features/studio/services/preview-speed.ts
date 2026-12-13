// The preview's watch speed: which speeds there are and how to step through
// them. Counted in whole twentieths, so a speed is never 1.1500000001. Pure.

const STEP = 20;
const ONE = 1 * STEP;
const MAX = 2 * STEP;

/** The speeds one click away. The ones under 1× exist only as quick picks. */
export const QUICK_SPEEDS = [0.5, 0.75, 1, 1.25, 1.5, 2] as const;
const SLOW = QUICK_SPEEDS.map((s) => Math.round(s * STEP)).filter((s) => s < ONE);

export const SPEED_MIN = ONE / STEP;
export const SPEED_MAX = MAX / STEP;
export const SPEED_STEP = 1 / STEP;

/** The nearest speed the preview offers; 1× for anything outside its range. */
export function clampSpeed(value: unknown): number {
  if (typeof value !== 'number' || !Number.isFinite(value)) return 1;
  const units = Math.round(value * STEP);
  return (units >= ONE && units <= MAX) || SLOW.includes(units) ? units / STEP : 1;
}

/** One step faster or slower: 0.05 between 1× and 2×, quick pick to quick pick
 *  under 1×. Slower stops at 1× when it comes from above. */
export function stepSpeed(current: number, direction: 1 | -1): number {
  const units = Math.round(clampSpeed(current) * STEP);
  if (units >= ONE) return Math.min(MAX, Math.max(ONE, units + direction)) / STEP;
  const walk = [...SLOW, ONE];
  return walk[Math.max(0, walk.indexOf(units) + direction)] / STEP;
}

/** "1.15×"; under 1× as the quick pick is written, "0.5×". */
export function formatSpeed(value: number): string {
  return `${value >= 1 ? value.toFixed(2) : value}×`;
}

/** A remembered speed; a missing or bad one means 1×. */
export function parseStoredSpeed(raw: string | null): number {
  return raw === null || raw.trim() === '' ? 1 : clampSpeed(Number(raw));
}
