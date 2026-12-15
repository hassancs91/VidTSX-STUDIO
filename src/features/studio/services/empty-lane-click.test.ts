import { describe, expect, it } from 'vitest';
import { resolveEmptyLaneUp } from './empty-lane-click';

describe('resolveEmptyLaneUp (1.6.2 Item 7)', () => {
  it('seeks and clears selection on a plain click without dragging', () => {
    expect(
      resolveEmptyLaneUp({
        passedThreshold: false,
        additive: false,
        startX: 250,
        pxPerSecond: 50,
        maxSeconds: 30,
      }),
    ).toEqual({ kind: 'seek-and-clear', seconds: 5 });
  });

  it('clamps seek time to [0, maxSeconds]', () => {
    expect(
      resolveEmptyLaneUp({
        passedThreshold: false,
        additive: false,
        startX: -20,
        pxPerSecond: 50,
        maxSeconds: 10,
      }),
    ).toEqual({ kind: 'seek-and-clear', seconds: 0 });
    expect(
      resolveEmptyLaneUp({
        passedThreshold: false,
        additive: false,
        startX: 9999,
        pxPerSecond: 50,
        maxSeconds: 10,
      }),
    ).toEqual({ kind: 'seek-and-clear', seconds: 10 });
  });

  it('returns marquee (no seek) when pointer dragged past threshold', () => {
    expect(
      resolveEmptyLaneUp({
        passedThreshold: true,
        additive: false,
        startX: 250,
        pxPerSecond: 50,
        maxSeconds: 30,
      }),
    ).toEqual({ kind: 'marquee' });
  });

  it('returns noop (no seek, no clear) for Shift/Ctrl/Meta click', () => {
    expect(
      resolveEmptyLaneUp({
        passedThreshold: false,
        additive: true,
        startX: 250,
        pxPerSecond: 50,
        maxSeconds: 30,
      }),
    ).toEqual({ kind: 'noop' });
  });
});
