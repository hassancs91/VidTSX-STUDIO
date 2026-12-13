// The ink layer over the preview. While drawing it takes the pointer and
// paints the marks as they are made; otherwise it is click-through and shows
// a drawing only while the preview stands, paused, on that drawing's frame.
// While the video plays, notes in view are named in the corner. It never
// exists in an export.

import { useEffect, useRef, useState } from 'react';
import type { StudioFeedbackStroke } from '@shared/types/studio-feedback';
import type { FeedbackSession } from '../../hooks/useFeedbackSession';
import { drawStrokes, extendStroke, isStrokeBigEnough, pointToFraction, startStroke } from '../../services/feedback-strokes';
import { frameOf, inkItemsOnFrame, notesInView } from '../../services/feedback-view';

interface Props {
  feedback: FeedbackSession;
  /** Feedback is off in the preview: no notes and no saved drawings. The
   *  overlay stays mounted, because pictures are measured from its box. */
  hidden?: boolean;
  isPlaying: boolean;
  /** usePlayback.subscribe: the playhead is not React state. */
  subscribePlayhead: (listener: (seconds: number) => void) => () => void;
}

export function FeedbackOverlay({ feedback, hidden = false, isPlaying, subscribePlayhead }: Props) {
  const { items, draw, picturing, fps, frameRef, tool, color, size, commitStroke } = feedback;
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [box, setBox] = useState({ width: 0, height: 0 });
  const [frame, setFrame] = useState(0);
  const [inView, setInView] = useState<number[]>([]);
  // The mark being made. The ref is the truth: pointer events can arrive
  // faster than React renders, and a handler must never extend a stale stroke.
  const [current, setCurrentState] = useState<StudioFeedbackStroke | null>(null);
  const currentRef = useRef<StudioFeedbackStroke | null>(null);
  const setCurrent = (stroke: StudioFeedbackStroke | null) => {
    currentRef.current = stroke;
    setCurrentState(stroke);
  };
  const itemsRef = useRef(items);
  itemsRef.current = items;

  useEffect(() => {
    const el = frameRef.current;
    if (!el) return;
    const observer = new ResizeObserver(() => {
      const rect = el.getBoundingClientRect();
      setBox({ width: rect.width, height: rect.height });
    });
    observer.observe(el);
    return () => observer.disconnect();
  }, [frameRef]);

  // Follow the playhead; both setters bail out while their value is unchanged.
  useEffect(
    () =>
      subscribePlayhead((seconds) => {
        setFrame(frameOf(seconds, fps));
        const ids = notesInView(itemsRef.current, seconds).map((i) => i.id);
        setInView((prev) => (prev.join() === ids.join() ? prev : ids));
      }),
    [subscribePlayhead, fps],
  );

  const shown: StudioFeedbackStroke[] = draw
    ? [...draw.strokes, ...(current ? [current] : [])]
    : isPlaying || (hidden && !picturing) // the picture of a drawing always has its marks
      ? []
      : inkItemsOnFrame(items, frame, fps).flatMap((i) => i.drawing?.strokes ?? []);

  useEffect(() => {
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext('2d');
    if (!canvas || !ctx) return;
    const dpr = window.devicePixelRatio || 1;
    const width = Math.round(box.width * dpr);
    const height = Math.round(box.height * dpr);
    if (canvas.width !== width) canvas.width = width;
    if (canvas.height !== height) canvas.height = height;
    ctx.clearRect(0, 0, width, height);
    drawStrokes(ctx, shown, width, height);
  });

  const at = (event: React.PointerEvent) => {
    const rect = frameRef.current?.getBoundingClientRect();
    return rect ? pointToFraction(event.clientX, event.clientY, rect) : null;
  };

  // Notes are named only while the video plays. Paused, the Feedback tab shows
  // them, and the picture of a drawing is taken from this box with nothing over it.
  const notes = draw || hidden || !isPlaying ? [] : items.filter((i) => inView.includes(i.id));

  return (
    <div
      ref={frameRef}
      data-feedback-overlay
      data-drawing={draw ? 'on' : 'off'}
      className={`absolute inset-0 ${draw ? 'cursor-crosshair touch-none' : 'pointer-events-none'}`}
      onPointerDown={(event) => {
        if (!draw || event.button !== 0) return;
        const point = at(event);
        if (!point) return;
        event.preventDefault();
        // Drawing after typing in the note box: the keys go back to the drawing.
        if (document.activeElement instanceof HTMLTextAreaElement) document.activeElement.blur();
        event.currentTarget.setPointerCapture(event.pointerId);
        setCurrent(startStroke(tool, color, size, point));
      }}
      onPointerMove={(event) => {
        const stroke = currentRef.current;
        if (!stroke) return;
        const point = at(event);
        if (point) setCurrent(extendStroke(stroke, point));
      }}
      onPointerUp={() => {
        const stroke = currentRef.current;
        if (!stroke) return;
        if (isStrokeBigEnough(stroke)) commitStroke(stroke);
        setCurrent(null);
      }}
      onPointerCancel={() => setCurrent(null)}
    >
      <canvas ref={canvasRef} aria-hidden className="absolute inset-0 w-full h-full pointer-events-none" />
      {notes.length > 0 && (
        <div className="absolute left-2 top-2 flex flex-col gap-1 max-w-[46%] pointer-events-none">
          {notes.map((item) => (
            <div
              key={item.id}
              dir="auto"
              className="px-2 py-0.5 rounded-[4px] text-[11px] leading-snug text-text-primary bg-app-base/85 border-l-2 border-accent-amber"
            >
              #{item.id} {item.text || (item.drawing ? 'Drawing' : 'Note')}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
