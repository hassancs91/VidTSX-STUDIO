// Decision rule when a press on empty timeline space ends: a drag past the
// threshold was a marquee box; a Shift/Ctrl click keeps the selection and does
// not seek; a plain click without moving seeks to the pressed time (unsnapped)
// and clears the selection.

export interface EmptyLaneUpInput {
  passedThreshold: boolean;
  additive: boolean;
  /** X coordinate in lane content pixels where the pointer went down. */
  startX: number;
  pxPerSecond: number;
  maxSeconds: number;
}

export type EmptyLaneUpOutcome =
  | { kind: 'marquee' }
  | { kind: 'noop' }
  | { kind: 'seek-and-clear'; seconds: number };

export function resolveEmptyLaneUp(input: EmptyLaneUpInput): EmptyLaneUpOutcome {
  if (input.passedThreshold) return { kind: 'marquee' };
  if (input.additive) return { kind: 'noop' };
  const raw = input.pxPerSecond > 0 ? input.startX / input.pxPerSecond : 0;
  const max = Math.max(0, input.maxSeconds);
  const seconds = Math.min(max, Math.max(0, raw));
  return { kind: 'seek-and-clear', seconds };
}
