// The wiring of useFeedbackSync: after the edit settles it sends what moved
// and what the review cards decided, once; nothing while not ready, when all
// is in place, or when the editor closes first.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { StudioFeedbackItem } from '@shared/types/studio-feedback';
import type { StudioProposal, StudioTimeline } from '../types';

vi.mock('react', async (importOriginal) => ({
  ...(await importOriginal<Record<string, unknown>>()),
  ...(await import('./hook-test-runtime')).fakeReact,
}));

const { useFeedbackSync } = await import('./useFeedbackSync');
const { renderHookOnce } = await import('./hook-test-runtime');

const timeline: StudioTimeline = {
  tracks: [{ id: 'v1', kind: 'video', name: 'Main', clips: [{ id: 'a', kind: 'video', assetId: 'talk', timelineStart: 3, duration: 10, sourceIn: 0 }] }],
};
const note: StudioFeedbackItem = {
  id: 1, time: 7, frame: 210, text: 'here', status: 'open', createdAt: '', updatedAt: '', card: 'p1',
  anchors: [{ clipId: 'a', trackId: 'v1', kind: 'video', assetId: 'talk', sourceTime: 7 }],
};
const applied: StudioProposal = { id: 'p1', kind: 'cut-plan', status: 'applied', createdAt: '', items: [] };

beforeEach(() => vi.useFakeTimers());
afterEach(() => vi.useRealTimers());

describe('useFeedbackSync', () => {
  it('sends the move and the card outcome once the edit has settled', () => {
    const sync = vi.fn(async () => true);
    const view = renderHookOnce(() => useFeedbackSync({ ready: true, items: [note], timeline, proposals: [applied], fps: 30, sync }));
    expect(sync).not.toHaveBeenCalled();
    vi.advanceTimersByTime(200);
    expect(sync).toHaveBeenCalledTimes(1);
    expect(sync).toHaveBeenCalledWith([
      { id: 1, place: { time: 10, end: null, cutOut: false } },
      { id: 1, card: 'applied' },
    ]);
    view.unmount();
  });

  it('sends nothing while the list is not ready, or when every item is in place', () => {
    const sync = vi.fn(async () => true);
    renderHookOnce(() => useFeedbackSync({ ready: false, items: [note], timeline, proposals: [applied], fps: 30, sync }));
    vi.advanceTimersByTime(200);
    const inPlace = { ...note, time: 10, card: undefined };
    renderHookOnce(() => useFeedbackSync({ ready: true, items: [inPlace], timeline, proposals: [], fps: 30, sync }));
    vi.advanceTimersByTime(200);
    expect(sync).not.toHaveBeenCalled();
  });

  it('sends nothing when the editor closes before the edit has settled', () => {
    const sync = vi.fn(async () => true);
    const view = renderHookOnce(() => useFeedbackSync({ ready: true, items: [note], timeline, proposals: [applied], fps: 30, sync }));
    view.unmount();
    vi.advanceTimersByTime(200);
    expect(sync).not.toHaveBeenCalled();
  });
});
