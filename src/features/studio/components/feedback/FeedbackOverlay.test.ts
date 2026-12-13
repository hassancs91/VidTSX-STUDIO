// What the overlay paints over the picture, with feedback shown and hidden.
import { renderToStaticMarkup } from 'react-dom/server';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { StudioFeedbackItem, StudioFeedbackStroke } from '@shared/types/studio-feedback';
import type { FeedbackSession } from '../../hooks/useFeedbackSession';

const drawStrokes = vi.hoisted(() => vi.fn());
// The first ref the overlay makes is its canvas: give it one, so the paint effect runs.
const firstRef = vi.hoisted(() => ({ pending: false }));

vi.mock('react', async (importOriginal) => {
  const { fakeReact } = await import('../../hooks/hook-test-runtime');
  const canvas = { width: 0, height: 0, getContext: () => ({ clearRect: () => undefined }) };
  return {
    ...(await importOriginal<Record<string, unknown>>()),
    ...fakeReact,
    useRef: (initial: unknown) => {
      const ref = fakeReact.useRef(initial);
      if (firstRef.pending) ref.current = canvas;
      firstRef.pending = false;
      return ref;
    },
  };
});
vi.mock('../../services/feedback-strokes', async (importOriginal) => ({
  ...(await importOriginal<Record<string, unknown>>()),
  drawStrokes,
}));

const { renderHookOnce } = await import('../../hooks/hook-test-runtime');
const { FeedbackOverlay } = await import('./FeedbackOverlay');

const mark: StudioFeedbackStroke = { tool: 'brush', color: '#ff3b30', w: 0.01, pts: [[0.1, 0.1], [0.5, 0.5]] };
const drawn: StudioFeedbackItem = {
  id: 1, time: 0, frame: 0, text: 'Move the logo up', status: 'open', createdAt: '', updatedAt: '', drawing: { strokes: [mark] },
};

function overlay(over: { hidden: boolean; isPlaying?: boolean; draw?: FeedbackSession['draw']; picturing?: boolean }) {
  const feedback = {
    items: [drawn], draw: over.draw ?? null, picturing: over.picturing ?? false, fps: 30, frameRef: { current: null },
    tool: 'brush', color: '#ff3b30', size: 0.01, commitStroke: () => undefined,
  } as unknown as FeedbackSession;
  firstRef.pending = true;
  const view = renderHookOnce(() =>
    FeedbackOverlay({
      feedback,
      hidden: over.hidden,
      isPlaying: over.isPlaying ?? false,
      subscribePlayhead: (listener) => {
        listener(0);
        return () => undefined;
      },
    }),
  );
  return { html: renderToStaticMarkup(view.rerender()), strokes: drawStrokes.mock.calls.at(-1)?.[1] as StudioFeedbackStroke[] };
}

beforeEach(() => {
  drawStrokes.mockClear();
  vi.stubGlobal('window', { devicePixelRatio: 1 });
});

describe('FeedbackOverlay', () => {
  it('shown: paints the drawing on its frame, and names the note while playing', () => {
    expect(overlay({ hidden: false }).strokes).toEqual([mark]);
    expect(overlay({ hidden: false, isPlaying: true }).html).toContain('#1 Move the logo up');
  });

  it('hidden: paints no drawing and no note, and keeps its box', () => {
    const paused = overlay({ hidden: true });
    expect(paused.strokes).toEqual([]);
    expect(paused.html).toContain('data-feedback-overlay');
    expect(overlay({ hidden: true, isPlaying: true }).html).not.toContain('Move the logo up');
  });

  it('hidden: a drawing in progress is painted all the same', () => {
    expect(overlay({ hidden: true, draw: { id: 1, strokes: [mark, mark] } }).strokes).toEqual([mark, mark]);
  });

  it('hidden: the marks are there while the picture of the drawing is taken', () => {
    expect(overlay({ hidden: true, picturing: true }).strokes).toEqual([mark]);
  });
});
