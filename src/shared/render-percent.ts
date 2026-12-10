/**
 * A progress percent as shown and sent: rounded and clamped to 0–100
 * (a non-finite value reads 0). Every render phase
 * (preparing, extracting audio, bundling, rendering, finishing) uses 0–100.
 */
export function clampPercent(value: number): number {
  if (!Number.isFinite(value)) return 0;
  return Math.min(100, Math.max(0, Math.round(value)));
}
