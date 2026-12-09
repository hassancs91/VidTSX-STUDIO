import { useCallback, useEffect, useRef } from 'react';
import { startEdgeAutoScroll } from '../services/edge-autoscroll';

interface Options {
  /** The horizontally scrolling lanes viewport. */
  scrollRef: React.RefObject<HTMLDivElement | null>;
  pxPerSecond: number;
  /** The ruler's length — a scrub never seeks past it. */
  maxSeconds: number;
  /** Display-coordinate seek (the panel's playback surface). */
  seek: (seconds: number) => void;
}

export interface UseScrubDragResult {
  onScrubPointerDown: (event: React.PointerEvent) => void;
}

/**
 * Ruler scrub: press and drag to move the playhead. Holding the pointer near
 * or past either edge of the lanes viewport scrolls the timeline (edge
 * auto-scroll) with the playhead pinned at the edge, so one drag can travel
 * the whole edit.
 */
export function useScrubDrag({
  scrollRef,
  pxPerSecond,
  maxSeconds,
  seek,
}: Options): UseScrubDragResult {
  const ppsRef = useRef(pxPerSecond);
  ppsRef.current = pxPerSecond;
  const maxSecondsRef = useRef(maxSeconds);
  maxSecondsRef.current = maxSeconds;
  const seekRef = useRef(seek);
  seekRef.current = seek;
  const endRef = useRef<(() => void) | null>(null);

  useEffect(() => () => endRef.current?.(), []);

  const onScrubPointerDown = useCallback(
    (event: React.PointerEvent) => {
      if (event.button !== 0) return;
      const el = scrollRef.current;
      if (!el) return;
      endRef.current?.();
      let clientX = event.clientX;

      // Clamped to the visible lanes so the playhead never leaves the view, and
      // to the ruler's end: the playhead's head pokes a few px past its time,
      // which widens the scroll area — unclamped, the edge scroll would chase
      // it forever.
      const seekAtPointer = () => {
        const rect = el.getBoundingClientRect();
        const x = Math.min(Math.max(clientX, rect.left), rect.left + el.clientWidth);
        const seconds = (x - rect.left + el.scrollLeft) / ppsRef.current;
        seekRef.current(Math.min(maxSecondsRef.current, Math.max(0, seconds)));
      };
      const autoScroll = startEdgeAutoScroll(el, clientX, seekAtPointer);

      const onMove = (e: PointerEvent) => {
        clientX = e.clientX;
        seekAtPointer();
        autoScroll.update(clientX);
      };
      const end = () => {
        autoScroll.stop();
        window.removeEventListener('pointermove', onMove);
        window.removeEventListener('pointerup', end);
        window.removeEventListener('pointercancel', end);
        endRef.current = null;
      };

      seekAtPointer();
      window.addEventListener('pointermove', onMove);
      window.addEventListener('pointerup', end);
      window.addEventListener('pointercancel', end);
      endRef.current = end;
    },
    [scrollRef],
  );

  return { onScrubPointerDown };
}
