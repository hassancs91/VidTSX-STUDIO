import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  EDGE_BAND_PX,
  MAX_STEP_PX,
  edgeScrollStep,
  startEdgeAutoScroll,
  type ScrollViewport,
} from './edge-autoscroll';

// A 1000 px wide viewport at client x 100..1100 over content that scrolls 0..max.
const LEFT = 100;
const RIGHT = 1100;

function viewport(max: number): ScrollViewport {
  let scroll = 0;
  return {
    get scrollLeft() {
      return scroll;
    },
    set scrollLeft(value: number) {
      scroll = Math.min(max, Math.max(0, value));
    },
    clientWidth: RIGHT - LEFT,
    getBoundingClientRect: () => ({ left: LEFT }),
  };
}

let frames = new Map<number, (time: number) => void>();
let nextFrameId = 1;
let clock = 0;

/** Runs the pending frame callbacks `elapsedMs` after the previous frame. */
function runFrame(elapsedMs = 1000 / 60): void {
  clock += elapsedMs;
  const due = [...frames.values()];
  frames.clear();
  for (const callback of due) callback(clock);
}

beforeEach(() => {
  frames = new Map();
  nextFrameId = 1;
  clock = 0;
  vi.stubGlobal('requestAnimationFrame', (callback: (time: number) => void) => {
    const id = nextFrameId++;
    frames.set(id, callback);
    return id;
  });
  vi.stubGlobal('cancelAnimationFrame', (id: number) => frames.delete(id));
});

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('edgeScrollStep', () => {
  it('is 0 clear of both bands, including the band boundaries', () => {
    expect(edgeScrollStep(600, LEFT, RIGHT)).toBe(0);
    expect(edgeScrollStep(RIGHT - EDGE_BAND_PX, LEFT, RIGHT)).toBe(0);
    expect(edgeScrollStep(LEFT + EDGE_BAND_PX, LEFT, RIGHT)).toBe(0);
  });

  it('scrolls right inside the right band, faster the deeper it goes', () => {
    const shallow = edgeScrollStep(RIGHT - EDGE_BAND_PX + 3, LEFT, RIGHT);
    const atEdge = edgeScrollStep(RIGHT, LEFT, RIGHT);
    expect(shallow).toBeGreaterThan(0);
    expect(atEdge).toBeGreaterThan(shallow);
  });

  it('scrolls left inside the left band', () => {
    expect(edgeScrollStep(LEFT, LEFT, RIGHT)).toBeLessThan(0);
  });

  it('caps the step far past either edge', () => {
    expect(edgeScrollStep(RIGHT + 5000, LEFT, RIGHT)).toBe(MAX_STEP_PX);
    expect(edgeScrollStep(LEFT - 5000, LEFT, RIGHT)).toBe(-MAX_STEP_PX);
  });
});

describe('startEdgeAutoScroll', () => {
  it('never scrolls for a click with jitter inside an edge band', () => {
    const el = viewport(5000);
    const onScroll = vi.fn();
    const auto = startEdgeAutoScroll(el, RIGHT - 10, onScroll);
    auto.update(RIGHT - 9);
    expect(frames.size).toBe(0);
    expect(el.scrollLeft).toBe(0);
  });

  it('keeps scrolling while the pointer is held still past the edge', () => {
    const el = viewport(5000);
    const onScroll = vi.fn();
    const auto = startEdgeAutoScroll(el, 600, onScroll);
    auto.update(RIGHT + 60);
    for (let i = 0; i < 5; i++) runFrame();
    expect(onScroll).toHaveBeenCalledTimes(5);
    expect(el.scrollLeft).toBe(5 * edgeScrollStep(RIGHT + 60, LEFT, RIGHT));
    expect(auto.scrolledPx()).toBe(el.scrollLeft);
  });

  it('keeps the same speed when frames run slow', () => {
    const el = viewport(5000);
    const auto = startEdgeAutoScroll(el, 600, () => {});
    const nominal = edgeScrollStep(RIGHT + 60, LEFT, RIGHT);
    auto.update(RIGHT + 60);
    runFrame(); // the first frame always counts as one nominal frame
    runFrame(1000 / 30);
    runFrame(1000 / 30);
    expect(el.scrollLeft).toBe(nominal + 4 * nominal);
  });

  it('counts a stalled frame as at most 50 ms', () => {
    const el = viewport(5000);
    const auto = startEdgeAutoScroll(el, 600, () => {});
    const nominal = edgeScrollStep(RIGHT + 60, LEFT, RIGHT);
    auto.update(RIGHT + 60);
    runFrame();
    runFrame(2000);
    expect(el.scrollLeft).toBe(nominal + 3 * nominal);
  });

  it('moves at least 1 px per frame on fast screens', () => {
    const el = viewport(5000);
    const auto = startEdgeAutoScroll(el, 600, () => {});
    const x = RIGHT - EDGE_BAND_PX + 1; // the slowest step: 1 px per 60 Hz frame
    auto.update(x);
    runFrame();
    runFrame(1000 / 120);
    runFrame(1000 / 120);
    expect(el.scrollLeft).toBe(3);
  });

  it('stops at the end of the content and resumes on the next move', () => {
    const el = viewport(50);
    const auto = startEdgeAutoScroll(el, 600, () => {});
    auto.update(RIGHT + 200);
    for (let i = 0; i < 5; i++) runFrame();
    expect(el.scrollLeft).toBe(50);
    expect(frames.size).toBe(0);
    auto.update(RIGHT + 210);
    expect(frames.size).toBe(1);
  });

  it('stops scrolling once the pointer leaves the band', () => {
    const el = viewport(5000);
    const auto = startEdgeAutoScroll(el, 600, () => {});
    auto.update(RIGHT + 60);
    runFrame();
    const scrolled = el.scrollLeft;
    auto.update(600);
    runFrame();
    expect(el.scrollLeft).toBe(scrolled);
    expect(frames.size).toBe(0);
  });

  it('cancels the pending frame on stop and ignores later moves', () => {
    const el = viewport(5000);
    const onScroll = vi.fn();
    const auto = startEdgeAutoScroll(el, 600, onScroll);
    auto.update(RIGHT + 60);
    auto.stop();
    auto.update(RIGHT + 80);
    runFrame();
    expect(onScroll).not.toHaveBeenCalled();
    expect(el.scrollLeft).toBe(0);
  });
});
