import { useEffect, useRef } from 'react';

interface Props {
  subscribe: (listener: (seconds: number) => void) => () => void;
  pxPerSecond: number;
  heightPx: number;
  /** Where the grab strip starts — below the ruler, which scrubs on its own
   *  (and whose markers must stay clickable under the playhead). */
  grabTopPx: number;
  /** Press on the line anywhere down the lanes = a ruler scrub. */
  onGrabPointerDown: (event: React.PointerEvent) => void;
}

/** The playhead line. Position is written straight to the DOM from the
 *  playback feed — during playback this component never re-renders.
 *
 *  The line paints above everything, but its grab strip is a separate element
 *  stacked BELOW the clip handles (trim, fade, transition joins): after a split
 *  the playhead sits on the cut, and those handles must still win there. It
 *  stays above clip bodies and empty lane space, so the line can be dragged
 *  from any track. */
export function TimelinePlayhead({
  subscribe,
  pxPerSecond,
  heightPx,
  grabTopPx,
  onGrabPointerDown,
}: Props) {
  const lineRef = useRef<HTMLDivElement>(null);
  const grabRef = useRef<HTMLDivElement>(null);
  const pxPerSecondRef = useRef(pxPerSecond);
  pxPerSecondRef.current = pxPerSecond;

  useEffect(() => {
    let raf = 0;
    let latest = 0;
    let queued = false;
    const paint = () => {
      queued = false;
      place(latest * pxPerSecondRef.current, lineRef.current, grabRef.current);
    };
    const unsubscribe = subscribe((seconds) => {
      latest = seconds;
      if (queued) return;
      queued = true;
      raf = requestAnimationFrame(paint);
    });
    return () => {
      unsubscribe();
      cancelAnimationFrame(raf);
    };
  }, [subscribe]);

  // Zoom changes the px/second scale, so repaint at the new scale immediately.
  useEffect(() => {
    const unsubscribe = subscribe((seconds) => {
      place(seconds * pxPerSecond, lineRef.current, grabRef.current);
    });
    unsubscribe();
  }, [pxPerSecond, subscribe]);

  return (
    <>
      <div
        ref={grabRef}
        data-playhead-grab
        className="group absolute -left-[6px] w-[13px] z-[5] cursor-ew-resize flex justify-center"
        style={{ top: grabTopPx, height: Math.max(0, heightPx - grabTopPx), willChange: 'transform' }}
        onPointerDown={onGrabPointerDown}
      >
        <div className="w-[3px] h-full opacity-0 group-hover:opacity-100 bg-accent-red/35 transition-opacity" />
      </div>
      <div
        ref={lineRef}
        data-playhead-line
        className="absolute top-0 left-0 z-30 pointer-events-none"
        style={{ height: heightPx, willChange: 'transform' }}
      >
        <div className="absolute inset-y-0 left-0 w-px bg-accent-red" />
        <div
          className="sticky top-0 -ml-[4px] w-[9px] h-[7px] bg-accent-red"
          style={{ clipPath: 'polygon(0 0, 100% 0, 50% 100%)' }}
        />
      </div>
    </>
  );
}

function place(x: number, line: HTMLDivElement | null, grab: HTMLDivElement | null) {
  const transform = `translateX(${x}px)`;
  if (line) line.style.transform = transform;
  if (grab) grab.style.transform = transform;
}
