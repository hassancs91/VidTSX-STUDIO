import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { StudioTimeline } from '../types';

vi.mock('react', async (importOriginal) => ({
  ...(await importOriginal<Record<string, unknown>>()),
  ...(await import('./hook-test-runtime')).fakeReact,
}));
vi.mock('../services/edge-autoscroll', () => ({
  startEdgeAutoScroll: () => ({ update: () => {}, stop: () => {} }),
}));

import { renderHookOnce } from './hook-test-runtime';
import { useMarqueeSelect } from './useMarqueeSelect';

const timeline: StudioTimeline = {
  tracks: [
    {
      id: 'v1',
      kind: 'video',
      name: 'V1',
      clips: [
        { id: 'c1', kind: 'video', assetId: 'a1', timelineStart: 0, duration: 2, sourceIn: 0 },
        { id: 'c2', kind: 'video', assetId: 'a1', timelineStart: 4, duration: 2, sourceIn: 0 },
      ],
    },
  ],
};

function setup(selectedClipIds: string[] = ['c1']) {
  const listeners = new Map<string, Set<(e: PointerEvent) => void>>();
  vi.stubGlobal('window', {
    addEventListener: (type: string, fn: (e: PointerEvent) => void) => {
      if (!listeners.has(type)) listeners.set(type, new Set());
      listeners.get(type)!.add(fn);
    },
    removeEventListener: (type: string, fn: (e: PointerEvent) => void) => {
      listeners.get(type)?.delete(fn);
    },
  });
  const emit = (type: string, event: Partial<PointerEvent>) => {
    for (const fn of listeners.get(type) ?? []) fn(event as PointerEvent);
  };

  const lanesEl = {
    getBoundingClientRect: () => ({ left: 100, top: 200, width: 1000, height: 300 }),
  } as unknown as HTMLDivElement;
  const scrollEl = {
    clientWidth: 1000,
    getBoundingClientRect: () => ({ left: 100, top: 176, width: 1000, height: 324 }),
  } as unknown as HTMLDivElement;

  const selectMany = vi.fn();
  const clearSelection = vi.fn();
  const onEmptyClickSeek = vi.fn();

  const view = renderHookOnce(() =>
    useMarqueeSelect({
      timeline,
      pxPerSecond: 50,
      maxSeconds: 20,
      trackHeight: 56,
      scrollRef: { current: scrollEl },
      lanesRef: { current: lanesEl },
      selectedClipIds,
      selectMany,
      clearSelection,
      onEmptyClickSeek,
    }),
  );

  return { view, emit, selectMany, clearSelection, onEmptyClickSeek };
}

describe('useMarqueeSelect (1.6.2 Item 7)', () => {
  beforeEach(() => vi.restoreAllMocks());
  afterEach(() => vi.unstubAllGlobals());

  it('plain click on empty space seeks to that time and clears selection', () => {
    const { view, emit, clearSelection, onEmptyClickSeek, selectMany } = setup(['c1']);
    view.result.onLanePointerDown({
      button: 0,
      clientX: 250, // 150px into lanes -> 3.0s at 50 px/s
      clientY: 220,
      ctrlKey: false,
      metaKey: false,
      shiftKey: false,
    } as React.PointerEvent);
    emit('pointerup', {});

    expect(clearSelection).toHaveBeenCalledTimes(1);
    expect(onEmptyClickSeek).toHaveBeenCalledWith(3);
    expect(selectMany).not.toHaveBeenCalled();
    view.unmount();
  });

  it('dragging past threshold draws the selection box and does not seek', () => {
    const { view, emit, clearSelection, onEmptyClickSeek, selectMany } = setup([]);
    view.result.onLanePointerDown({
      button: 0,
      clientX: 110,
      clientY: 210,
      ctrlKey: false,
      metaKey: false,
      shiftKey: false,
    } as React.PointerEvent);
    emit('pointermove', { clientX: 220, clientY: 240 });
    emit('pointerup', {});

    expect(selectMany).toHaveBeenCalledWith(['c1'], false);
    expect(onEmptyClickSeek).not.toHaveBeenCalled();
    expect(clearSelection).not.toHaveBeenCalled();
    view.unmount();
  });

  it('Shift-click on empty space keeps selection and does not seek (even when selection is empty)', () => {
    const { view, emit, clearSelection, onEmptyClickSeek } = setup([]);
    view.result.onLanePointerDown({
      button: 0,
      clientX: 250,
      clientY: 220,
      ctrlKey: false,
      metaKey: false,
      shiftKey: true,
    } as React.PointerEvent);
    emit('pointerup', {});

    expect(clearSelection).not.toHaveBeenCalled();
    expect(onEmptyClickSeek).not.toHaveBeenCalled();
    view.unmount();
  });

  it('Ctrl-click on empty space keeps existing selection and does not seek', () => {
    const { view, emit, clearSelection, onEmptyClickSeek } = setup(['c1']);
    view.result.onLanePointerDown({
      button: 0,
      clientX: 250,
      clientY: 220,
      ctrlKey: true,
      metaKey: false,
      shiftKey: false,
    } as React.PointerEvent);
    emit('pointerup', {});

    expect(clearSelection).not.toHaveBeenCalled();
    expect(onEmptyClickSeek).not.toHaveBeenCalled();
    view.unmount();
  });

  it('pointercancel cancels cleanly without seeking or clearing selection', () => {
    const { view, emit, clearSelection, onEmptyClickSeek } = setup(['c1']);
    view.result.onLanePointerDown({
      button: 0,
      clientX: 250,
      clientY: 220,
      ctrlKey: false,
      metaKey: false,
      shiftKey: false,
    } as React.PointerEvent);
    emit('pointercancel', {});

    expect(clearSelection).not.toHaveBeenCalled();
    expect(onEmptyClickSeek).not.toHaveBeenCalled();
    view.unmount();
  });
});
