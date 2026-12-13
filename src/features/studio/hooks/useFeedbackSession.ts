import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { SerializedTimeline } from '@shared/studio';
import type { StudioFeedbackStroke, StudioFeedbackTool } from '@shared/types/studio-feedback';
import { FEEDBACK_COLORS, FEEDBACK_SIZES } from '../services/feedback-strokes';
import { pictureOnFrame, previewSettled } from '../services/feedback-picture';
import { anchorsAt, frameOf, snapToFrame } from '../services/feedback-view';
import { useProjectFeedback } from './useProjectFeedback';
import type { UsePlaybackResult } from './usePlayback';

interface Options {
  projectId: string;
  /** What the preview shows: the picture's format and the clips for anchors. */
  serialized: SerializedTimeline | null;
  shots: readonly { id: string; name: string; activeVersion: number }[];
  assets: readonly { id: string; path?: string }[];
  playback: UsePlaybackResult;
  enabled: boolean;
  /** Bring the Feedback tab forward (a new note wants its text box). */
  onOpenPanel: () => void;
}

interface DrawState {
  id: number;
  strokes: StudioFeedbackStroke[];
}

const TOOL_KEYS: Record<string, StudioFeedbackTool> = { b: 'brush', a: 'arrow', c: 'circle', r: 'box' };
/** Keys that keep their own meaning while drawing; every other plain key stops there. */
const PASS_KEYS = new Set(['tab', 'shift', 'control', 'alt', 'meta']);

function isTextEntry(target: EventTarget | null): boolean {
  const el = target as HTMLElement | null;
  return !!el && (el.tagName === 'INPUT' || el.tagName === 'TEXTAREA' || el.isContentEditable);
}

/**
 * One editor's feedback session: the items, which one is selected, and the
 * drawing in progress. Making a note or a drawing pauses the preview and pins
 * the item to the frame the playhead is on.
 */
export function useFeedbackSession({ projectId, serialized, shots, assets, playback, enabled, onOpenPanel }: Options) {
  const fps = serialized?.fps ?? 30;
  const store = useProjectFeedback(projectId, { fps, width: serialized?.width ?? 1920, height: serialized?.height ?? 1080 });
  const [selectedId, setSelectedId] = useState<number | null>(null);
  // The drawing in progress. The ref is the truth for the handlers: two marks
  // can land before React renders, and the second must build on the first.
  const [draw, setDrawState] = useState<DrawState | null>(null);
  const drawRef = useRef<DrawState | null>(null);
  /** The picture of a finished drawing is being taken. */
  const [picturing, setPicturing] = useState(false);
  const setDraw = useCallback((next: DrawState | null) => {
    drawRef.current = next;
    setDrawState(next);
  }, []);
  const [tool, setTool] = useState<StudioFeedbackTool>('brush');
  const [color, setColor] = useState<string>(FEEDBACK_COLORS[0]);
  const [size, setSize] = useState<number>(FEEDBACK_SIZES[1].w);
  /** The picture's box on screen: what a drawing is pictured from. */
  const frameRef = useRef<HTMLDivElement | null>(null);
  const live = useRef({ serialized, shots, assets, items: store.items, selectedId });
  live.current = { serialized, shots, assets, items: store.items, selectedId };
  const { save, remove, capture, sync, fail } = store;

  useEffect(() => {
    setSelectedId(null);
    setDraw(null);
  }, [projectId, setDraw]);

  const anchorsNow = useCallback((time: number) => {
    const { serialized: tl, shots: s, assets: a } = live.current;
    return tl ? anchorsAt(tl, frameOf(time, tl.fps), s, a) : [];
  }, []);

  const select = useCallback(
    (id: number | null) => {
      setSelectedId(id);
      const item = live.current.items.find((i) => i.id === id);
      if (!item) return;
      playback.pause();
      playback.seek(item.time);
    },
    [playback],
  );

  /** Make the note cover from its frame up to `seconds`, or one moment again
   *  (null). The end keeps what was under its last frame, so it follows the video. */
  const setEnd = useCallback(
    async (id: number, seconds: number | null) => {
      if (seconds === null) return save({ id, end: null });
      const end = snapToFrame(seconds, fps);
      return save({ id, end, endAnchors: anchorsNow(Math.max(0, end - 1 / fps)) });
    },
    [save, fps, anchorsNow],
  );

  /** A new note on the frame the playhead is on. */
  const addNote = useCallback(async () => {
    playback.pause();
    const time = snapToFrame(playback.secondsRef.current, fps);
    playback.seek(time);
    const id = await save({ time, text: '', anchors: anchorsNow(time) });
    if (id === null) return;
    setSelectedId(id);
    onOpenPanel();
  }, [playback, fps, save, anchorsNow, onOpenPanel]);

  /** Draw on the frame the playhead is on: on its drawing if it has one, on
   *  the selected note if it sits on this frame, else on a new item. */
  const startDraw = useCallback(async () => {
    if (drawRef.current) return;
    playback.pause();
    const time = snapToFrame(playback.secondsRef.current, fps);
    playback.seek(time);
    const frame = frameOf(time, fps);
    const { items, selectedId: selected } = live.current;
    const onFrame = items.filter((i) => frameOf(i.time, fps) === frame);
    const target = onFrame.find((i) => i.drawing) ?? onFrame.find((i) => i.id === selected);
    const id = target ? target.id : await save({ time, text: '', anchors: anchorsNow(time) });
    if (id === null) return;
    setSelectedId(id);
    setDraw({ id, strokes: target?.drawing?.strokes ?? [] });
    onOpenPanel();
  }, [playback, fps, save, anchorsNow, onOpenPanel, setDraw]);

  /** Draw on an item that is already there, on its own frame. */
  const startDrawOn = useCallback(
    (id: number) => {
      const item = live.current.items.find((i) => i.id === id);
      if (!item || drawRef.current) return;
      playback.pause();
      playback.seek(item.time);
      setSelectedId(id);
      setDraw({ id, strokes: item.drawing?.strokes ?? [] });
    },
    [playback, setDraw],
  );

  const setStrokes = useCallback(
    (strokes: StudioFeedbackStroke[]) => {
      const current = drawRef.current;
      if (!current) return;
      setDraw({ id: current.id, strokes });
      void save({ id: current.id, drawing: strokes.length > 0 ? { strokes } : null });
    },
    [save, setDraw],
  );
  const commitStroke = useCallback(
    (stroke: StudioFeedbackStroke) => setStrokes([...(drawRef.current?.strokes ?? []), stroke]),
    [setStrokes],
  );
  const undoStroke = useCallback(() => setStrokes((drawRef.current?.strokes ?? []).slice(0, -1)), [setStrokes]);
  const clearStrokes = useCallback(() => setStrokes([]), [setStrokes]);

  /** Leave draw mode: an empty item goes away, a drawing is pictured on its frame. */
  const finishDraw = useCallback(async () => {
    const current = drawRef.current;
    if (!current) return;
    setDraw(null);
    const item = live.current.items.find((i) => i.id === current.id);
    if (current.strokes.length === 0) {
      if (item && item.text.trim() === '') {
        if (await remove(current.id)) setSelectedId((id) => (id === current.id ? null : id));
      }
      return;
    }
    if (!item) return;
    setPicturing(true);
    await pictureOnFrame({
      onFrame: () => frameOf(playback.secondsRef.current, fps) === frameOf(item.time, fps),
      goToFrame: () => {
        playback.pause();
        playback.seek(item.time);
      },
      settled: () => previewSettled(frameRef.current?.parentElement ?? null),
      capture: async () => {
        const rect = frameRef.current?.getBoundingClientRect();
        if (!rect || rect.width < 8 || rect.height < 8) return false;
        return capture(current.id, { x: rect.left, y: rect.top, width: rect.width, height: rect.height });
      },
      // Saving the marks again drops the picture that was kept with them.
      discard: async () => {
        await save({ id: current.id, drawing: { strokes: current.strokes } });
        fail('The picture of the drawing could not be taken. Open the drawing again and press Done.');
      },
    }).finally(() => setPicturing(false));
  }, [remove, capture, save, fail, setDraw, playback, fps]);

  // A drawing belongs to one frame: while it is being made the preview stays
  // there, whatever moves the playhead (the ruler, the Play button, a review).
  const drawingId = draw?.id ?? null;
  useEffect(() => {
    if (drawingId === null) return;
    return playback.subscribe(() => {
      // After the publish that is running, so its other listeners hear it first.
      queueMicrotask(() => {
        const item = live.current.items.find((i) => i.id === drawingId);
        if (!item || drawRef.current?.id !== drawingId) return;
        if (frameOf(playback.secondsRef.current, fps) === frameOf(item.time, fps)) return;
        playback.pause();
        playback.seek(item.time);
      });
    });
  }, [drawingId, playback, fps]);

  const removeItem = useCallback(
    async (id: number) => {
      if (drawRef.current?.id === id) setDraw(null);
      if (await remove(id)) setSelectedId((sel) => (sel === id ? null : sel));
    },
    [remove, setDraw],
  );

  // Keys: N note, D draw; while drawing B/A/C/R pick a tool, Ctrl+Z takes the
  // last mark back, Esc/Enter/D finish. Capture phase, so a drawing's keys
  // never reach the timeline's own shortcuts.
  useEffect(() => {
    if (!enabled) return;
    const onKeyDown = (event: KeyboardEvent) => {
      // Every visited screen stays mounted: act only while the preview is on screen.
      if (!frameRef.current || frameRef.current.offsetParent === null || isTextEntry(event.target)) return;
      const key = event.key.toLowerCase();
      const drawing = drawRef.current !== null;
      const handled = () => {
        event.preventDefault();
        event.stopPropagation();
      };
      if (drawing && (event.ctrlKey || event.metaKey) && key === 'z') {
        handled();
        undoStroke();
        return;
      }
      if (event.ctrlKey || event.metaKey || event.altKey) return;
      if (drawing) {
        if (TOOL_KEYS[key]) {
          handled();
          setTool(TOOL_KEYS[key]);
        } else if (key === 'escape' || key === 'enter' || key === 'd') {
          handled();
          void finishDraw();
        } else if (key === ' ' && event.target instanceof HTMLElement && event.target.closest('[data-feedback-bar] button')) {
          event.stopPropagation(); // Space presses the focused tool button
        } else if (!PASS_KEYS.has(key)) {
          handled(); // arrows would leave the frame, Delete would remove a clip
        }
        return;
      }
      if (key === 'n') {
        handled();
        void addNote();
      } else if (key === 'd') {
        handled();
        void startDraw();
      }
    };
    window.addEventListener('keydown', onKeyDown, true);
    return () => window.removeEventListener('keydown', onKeyDown, true);
  }, [enabled, addNote, startDraw, finishDraw, undoStroke]);

  return useMemo(
    () => ({
      fps,
      items: store.items,
      status: store.status,
      loadError: store.loadError,
      actionError: store.actionError,
      reload: store.reload,
      save,
      sync,
      setEnd,
      /** The list is read and no drawing is being made: items may be moved. */
      settled: store.status === 'ready' && draw === null,
      selectedId,
      select,
      addNote,
      removeItem,
      draw,
      picturing,
      startDraw,
      startDrawOn,
      finishDraw,
      commitStroke,
      undoStroke,
      clearStrokes,
      tool,
      setTool,
      color,
      setColor,
      size,
      setSize,
      frameRef,
    }),
    [fps, store.items, store.status, store.loadError, store.actionError, store.reload, save, sync, setEnd, selectedId, select, addNote, removeItem, draw, picturing, startDraw, startDrawOn, finishDraw, commitStroke, undoStroke, clearStrokes, tool, color, size],
  );
}

export type FeedbackSession = ReturnType<typeof useFeedbackSession>;
