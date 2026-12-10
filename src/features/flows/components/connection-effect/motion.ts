// Two small helpers for the connection effect's motion.

import { useEffect, useState } from 'react';

const QUERY = '(prefers-reduced-motion: reduce)';

/** The system "reduce motion" setting, live. */
export function usePrefersReducedMotion(): boolean {
  const [reduced, setReduced] = useState(() => window.matchMedia(QUERY).matches);
  useEffect(() => {
    const media = window.matchMedia(QUERY);
    const onChange = (): void => setReduced(media.matches);
    media.addEventListener('change', onChange);
    return () => media.removeEventListener('change', onChange);
  }, []);
  return reduced;
}

/**
 * 0 → 1 over `durationMs`, counted from `startedAt` (a `performance.now()`
 * value). It asks for a frame only while it is under 1, so it ends by itself.
 */
export function useProgress(durationMs: number, startedAt: number): number {
  const [now, setNow] = useState(() => performance.now());
  const done = durationMs <= 0 || now - startedAt >= durationMs;
  useEffect(() => {
    if (done) return;
    const frame = requestAnimationFrame((t) => setNow(t));
    return () => cancelAnimationFrame(frame);
  }, [now, done]);
  if (done) return 1;
  return Math.max(0, (now - startedAt) / durationMs);
}

/** A small overshoot at the end (the snap). */
export function easeOutBack(s: number): number {
  const c1 = 1.9;
  const c3 = c1 + 1;
  return 1 + c3 * Math.pow(s - 1, 3) + c1 * Math.pow(s - 1, 2);
}
