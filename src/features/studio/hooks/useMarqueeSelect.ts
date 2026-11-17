// Drag-select on empty lane space: press, drag a rectangle, every clip it
// touches joins the selection (Ctrl/Shift keeps the existing selection).
// A plain click that never moves clears the selection — the behaviour the
// empty-lane click always had. Holding the pointer at either edge of the
// lanes viewport scrolls it (edge auto-scroll) and the rectangle keeps growing.

import { useCallback, useEffect, useRef, useState } from 'react';
import type { StudioTimeline } from '../types';
import { clipsInRect } from '../services/timeline-group-ops';
import { startEdgeAutoScroll, type EdgeAutoScroll } from '../services/edge-autoscroll';

const DRAG_THRESHOLD_PX = 4;

export interface MarqueeRect {
  left: number;
  top: number;
  width: number;
  height: number;
}

interface Options {
  timeline: StudioTimeline;
  pxPerSecond: number;
  trackHeight: number;
  /** The horizontally scrolling lanes viewport — edge auto-scroll target. */
  scrollRef: React.RefObject<HTMLDivElement | null>;
  lanesRef: React.RefObject<HTMLDivElement | null>;
  selectedClipIds: string[];
  selectMany: (clipIds: string[], additive: boolean) => void;
  clearSelection: () => void;
}

interface MarqueeState {
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  /** Selection to keep underneath the rectangle (Ctrl/Shift marquee). */
  base: string[];
  passedThreshold: boolean;
  /** Last pointer seen — an edge auto-scroll frame re-derives the rectangle from it. */
  lastClientX: number;
  lastClientY: number;
  autoScroll: EdgeAutoScroll | null;
  /** The clips the rectangle last hit (joined ids); null before the first. */
  lastHitKey: string | null;
}

export function useMarqueeSelect({
  timeline,
  pxPerSecond,
  trackHeight,
  scrollRef,
  lanesRef,
  selectedClipIds,
  selectMany,
  clearSelection,
}: Options) {
  const stateRef = useRef<MarqueeState | null>(null);
  const [rect, setRect] = useState<MarqueeRect | null>(null);
  const latestRef = useRef({ timeline, pxPerSecond, selectedClipIds });
  latestRef.current = { timeline, pxPerSecond, selectedClipIds };

  // Lane (content) coordinates — the lanes scroll with the content, so a
  // point stays put under a scroll. X is clamped to the visible lanes: past
  // the viewport edge the rectangle pins there while the view scrolls, since
  // a rectangle poking past the content would widen the scroll area and the
  // edge scroll would chase it forever.
  const toLaneCoords = useCallback(
    (clientX: number, clientY: number) => {
      const lanes = lanesRef.current;
      if (!lanes) return null;
      const r = lanes.getBoundingClientRect();
      const view = scrollRef.current;
      let x = clientX;
      if (view) {
        const v = view.getBoundingClientRect();
        x = Math.min(Math.max(clientX, v.left), v.left + view.clientWidth);
      }
      return { x: x - r.left, y: clientY - r.top };
    },
    [lanesRef, scrollRef],
  );

  const applyPointer = useCallback(
    (state: MarqueeState) => {
      const point = toLaneCoords(state.lastClientX, state.lastClientY);
      if (!point) return;
      state.x2 = point.x;
      state.y2 = point.y;
      if (
        !state.passedThreshold &&
        Math.abs(state.x2 - state.x1) < DRAG_THRESHOLD_PX &&
        Math.abs(state.y2 - state.y1) < DRAG_THRESHOLD_PX
      ) {
        return;
      }
      state.passedThreshold = true;
      setRect({
        left: Math.min(state.x1, state.x2),
        top: Math.min(state.y1, state.y2),
        width: Math.abs(state.x2 - state.x1),
        height: Math.abs(state.y2 - state.y1),
      });
      const { timeline: current, pxPerSecond: pps } = latestRef.current;
      const hit = clipsInRect(current, pps, trackHeight, state);
      // selectMany always re-renders the editor — skip the frames (pointer
      // or edge scroll) that swept no new clip.
      const hitKey = hit.join('\n');
      if (hitKey === state.lastHitKey) return;
      state.lastHitKey = hitKey;
      selectMany([...state.base, ...hit], false);
    },
    [toLaneCoords, trackHeight, selectMany],
  );
  // The scroll loop outlives renders — it calls the latest applyPointer.
  const applyRef = useRef(applyPointer);
  applyRef.current = applyPointer;

  const onLanePointerDown = useCallback(
    (event: React.PointerEvent) => {
      if (event.button !== 0) return;
      const point = toLaneCoords(event.clientX, event.clientY);
      if (!point) return;
      const additive = event.ctrlKey || event.metaKey || event.shiftKey;
      const state: MarqueeState = {
        x1: point.x,
        y1: point.y,
        x2: point.x,
        y2: point.y,
        base: additive ? [...latestRef.current.selectedClipIds] : [],
        passedThreshold: false,
        lastClientX: event.clientX,
        lastClientY: event.clientY,
        autoScroll: null,
        lastHitKey: null,
      };
      const view = scrollRef.current;
      if (view) {
        state.autoScroll = startEdgeAutoScroll(view, event.clientX, () => applyRef.current(state));
      }
      stateRef.current = state;
    },
    [toLaneCoords, scrollRef],
  );

  // Unmount mid-drag: don't leave a scroll frame loop running.
  useEffect(() => () => stateRef.current?.autoScroll?.stop(), []);

  useEffect(() => {
    const onMove = (event: PointerEvent) => {
      const state = stateRef.current;
      if (!state) return;
      state.lastClientX = event.clientX;
      state.lastClientY = event.clientY;
      applyPointer(state);
      state.autoScroll?.update(event.clientX);
    };

    const onUp = () => {
      const state = stateRef.current;
      stateRef.current = null;
      setRect(null);
      if (!state) return;
      state.autoScroll?.stop();
      // A motionless press on empty lane space = the classic deselect click
      // (unless it was an additive press, which should not nuke the set).
      if (!state.passedThreshold && state.base.length === 0) clearSelection();
    };

    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
    return () => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
    };
  }, [applyPointer, clearSelection]);

  return { marqueeRect: rect, onLanePointerDown };
}
