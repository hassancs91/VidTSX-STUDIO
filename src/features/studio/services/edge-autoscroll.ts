// Edge auto-scroll for timeline drags. While a drag holds the pointer near or
// past either edge of the scrolling lanes viewport, the viewport scrolls on a
// frame loop — the pointer usually stops moving once it reaches the edge of
// the screen, so pointer events alone can't drive it. Drags that measure a
// pointer delta add `scrolledPx()` to it, so whatever is being dragged stays
// under the pointer while the view moves.

/** Band (px) inside each edge of the viewport where a held drag scrolls. */
export const EDGE_BAND_PX = 32;
/** Fastest scroll step, px per 60 Hz frame — reached once the pointer is well past the edge. */
export const MAX_STEP_PX = 40;
/** Steps are per 60 Hz frame and scaled by the real frame time, so a drag
 *  that re-renders heavily (or a 120 Hz screen) scrolls at the same speed. */
const NOMINAL_FRAME_MS = 1000 / 60;
/** Longest frame gap counted — a stall must not turn into a jump. */
const MAX_FRAME_MS = 50;
/** Pointer travel from the press before scrolling can start, so a click in an
 *  edge band (with a pixel of jitter) never scrolls — or drags what it hit. */
export const ARM_DISTANCE_PX = 4;

/**
 * Signed px to scroll per 60 Hz frame for a pointer at `clientX` over a
 * viewport spanning `left`..`right` (client px). Grows with depth into the
 * band and past the edge, capped at MAX_STEP_PX; 0 while clear of both bands.
 */
export function edgeScrollStep(clientX: number, left: number, right: number): number {
  const intoRight = clientX - (right - EDGE_BAND_PX);
  if (intoRight > 0) return Math.min(MAX_STEP_PX, Math.ceil(intoRight / 3));
  const intoLeft = left + EDGE_BAND_PX - clientX;
  if (intoLeft > 0) return -Math.min(MAX_STEP_PX, Math.ceil(intoLeft / 3));
  return 0;
}

/** The slice of the scroll element this needs (an HTMLElement in the app). */
export interface ScrollViewport {
  scrollLeft: number;
  readonly clientWidth: number;
  getBoundingClientRect(): { left: number };
}

export interface EdgeAutoScroll {
  /** Feed every pointermove's clientX. */
  update: (clientX: number) => void;
  /** Horizontal scroll since the press, px — add it to the pointer delta. */
  scrolledPx: () => number;
  /** End of the drag: cancels the pending frame. */
  stop: () => void;
}

/**
 * Starts edge auto-scroll for one drag, pressed at `startClientX`. `onScroll`
 * runs after every frame that actually scrolled, so the drag can re-derive its
 * position from the last pointer it saw.
 */
export function startEdgeAutoScroll(
  el: ScrollViewport,
  startClientX: number,
  onScroll: () => void,
): EdgeAutoScroll {
  const startScrollLeft = el.scrollLeft;
  let clientX = startClientX;
  let armed = false;
  let stopped = false;
  let raf = 0;
  /** Timestamp of the previous scrolling frame; null when the loop (re)starts. */
  let lastFrame: number | null = null;

  const tick = (time: number) => {
    raf = 0;
    const left = el.getBoundingClientRect().left;
    const nominal = edgeScrollStep(clientX, left, left + el.clientWidth);
    if (nominal === 0) return;
    const elapsed = lastFrame === null ? NOMINAL_FRAME_MS : Math.min(MAX_FRAME_MS, time - lastFrame);
    lastFrame = time;
    // At least 1 px: a sub-pixel write can round back to the same scrollLeft,
    // which would read as "at the end" below.
    const step = Math.sign(nominal) * Math.max(1, Math.round((Math.abs(nominal) * elapsed) / NOMINAL_FRAME_MS));
    const before = el.scrollLeft;
    el.scrollLeft = before + step;
    // At either end of the content: nothing left to reveal, so wait for the
    // pointer to move again.
    if (el.scrollLeft === before) return;
    onScroll();
    raf = requestAnimationFrame(tick);
  };

  return {
    update: (x) => {
      if (stopped) return;
      clientX = x;
      if (!armed && Math.abs(x - startClientX) < ARM_DISTANCE_PX) return;
      armed = true;
      if (!raf) {
        lastFrame = null;
        raf = requestAnimationFrame(tick);
      }
    },
    scrolledPx: () => el.scrollLeft - startScrollLeft,
    stop: () => {
      stopped = true;
      cancelAnimationFrame(raf);
      raf = 0;
    },
  };
}
