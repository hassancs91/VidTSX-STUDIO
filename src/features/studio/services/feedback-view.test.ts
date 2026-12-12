import { describe, expect, it } from 'vitest';
import type { SerializedTimeline } from '@shared/studio';
import type { StudioFeedbackItem, StudioFeedbackStroke } from '@shared/types/studio-feedback';
import { anchorsAt, countOpen, formatFeedbackTime, inkItemsOnFrame, notesInView, snapToFrame } from './feedback-view';
import {
  drawStrokes,
  extendStroke,
  isStrokeBigEnough,
  pointToFraction,
  startStroke,
  type InkContext,
} from './feedback-strokes';

const stroke: StudioFeedbackStroke = { tool: 'box', color: '#ff3b30', w: 0.01, pts: [[0.1, 0.1], [0.4, 0.5]] };
const item = (over: Partial<StudioFeedbackItem>): StudioFeedbackItem => ({
  id: 1, time: 0, frame: 0, text: '', status: 'open', createdAt: '', updatedAt: '', ...over,
});

describe('feedback view', () => {
  it('shows ink only on its own frame', () => {
    const items = [item({ id: 1, time: 2, drawing: { strokes: [stroke] } }), item({ id: 2, time: 2 })];
    expect(inkItemsOnFrame(items, 60, 30).map((i) => i.id)).toEqual([1]);
    expect(inkItemsOnFrame(items, 61, 30)).toEqual([]);
  });

  it('keeps a point note in view for a second and a range note for its range', () => {
    const items = [item({ id: 1, time: 2 }), item({ id: 2, time: 5, end: 9 })];
    expect(notesInView(items, 2.5).map((i) => i.id)).toEqual([1]);
    expect(notesInView(items, 3.1)).toEqual([]);
    expect(notesInView(items, 8.9).map((i) => i.id)).toEqual([2]);
    expect(notesInView(items, 9)).toEqual([]);
  });

  it('counts open items, snaps to the frame and formats times', () => {
    expect(countOpen([item({}), item({ id: 2, status: 'done' })])).toBe(1);
    expect(snapToFrame(1.017, 30)).toBeCloseTo(31 / 30);
    expect(snapToFrame(-4, 30)).toBe(0);
    expect(formatFeedbackTime(64.368)).toBe('1:04.37');
    expect(formatFeedbackTime(Number.NaN)).toBe('0:00.00');
  });

  it('names what is under the playhead: the shot with its version and frame, the media with its time', () => {
    const timeline = {
      width: 1080, height: 1920, fps: 30, durationInFrames: 300,
      tracks: [
        { id: 'v2', kind: 'video', clips: [{ id: 'c-shot', kind: 'tsx', from: 30, durationInFrames: 90, trimBefore: -6, tsx: { shotId: 'hook', mode: 'overlay' } }] },
        { id: 'v1', kind: 'video', clips: [{ id: 'c-face', kind: 'video', from: 0, durationInFrames: 300, trimBefore: 60, playbackRate: 2, assetId: 'a1' }] },
        { id: 'captions', kind: 'video', clips: [{ id: 'cap', kind: 'caption', from: 0, durationInFrames: 300 }] },
        { id: 'a1', kind: 'audio', clips: [{ id: 'c-late', kind: 'audio', from: 200, durationInFrames: 50, assetId: 'a2' }] },
      ],
    } as unknown as SerializedTimeline;
    const anchors = anchorsAt(timeline, 45, [{ id: 'hook', name: 'Hook wall', activeVersion: 3 }], [{ id: 'a1', path: 'D:\\media\\face take 2.mp4' }]);
    expect(anchors).toEqual([
      { clipId: 'c-shot', trackId: 'v2', kind: 'tsx', shotId: 'hook', shotVersion: 3, shotFrame: 9, name: 'Hook wall' },
      { clipId: 'c-face', trackId: 'v1', kind: 'video', assetId: 'a1', sourceTime: 5, name: 'face take 2.mp4' },
    ]);
    expect(anchorsAt(timeline, 45, [], [], 1)).toHaveLength(1);
    expect(anchorsAt(timeline, 999, [], [])).toEqual([]);
  });
});

describe('feedback ink', () => {
  const rect = { left: 100, top: 50, width: 200, height: 400 };

  it('turns a pointer position into fractions of the frame, clamped to it', () => {
    expect(pointToFraction(200, 250, rect)).toEqual([0.5, 0.5]);
    expect(pointToFraction(0, 9999, rect)).toEqual([0, 1]);
    expect(pointToFraction(10, 10, { ...rect, width: 0 })).toEqual([0, 0]);
  });

  it('grows a brush stroke and moves the end of a shape', () => {
    let brush = startStroke('brush', '#ffffff', 0.01, [0.1, 0.1]);
    brush = extendStroke(brush, [0.1005, 0.1]);
    expect(brush.pts).toHaveLength(2);
    brush = extendStroke(brush, [0.2, 0.2]);
    expect(brush.pts).toHaveLength(3);
    const arrow = extendStroke(extendStroke(startStroke('arrow', '#ffffff', 0.01, [0.1, 0.1]), [0.3, 0.3]), [0.6, 0.2]);
    expect(arrow.pts).toEqual([[0.1, 0.1], [0.6, 0.2]]);
  });

  it('drops a stray click and keeps a real mark', () => {
    expect(isStrokeBigEnough(startStroke('circle', '#ffffff', 0.01, [0.5, 0.5]))).toBe(false);
    expect(isStrokeBigEnough(startStroke('brush', '#ffffff', 0.01, [0.5, 0.5]))).toBe(false);
    expect(isStrokeBigEnough(stroke)).toBe(true);
  });

  it('paints every tool at the size of the canvas it is given, and skips a broken stroke', () => {
    const calls: string[] = [];
    const ctx = new Proxy({} as Record<string, unknown>, {
      get: (target, key: string) => (key in target ? target[key] : (...args: unknown[]) => void calls.push(`${key}(${args.map((a) => (typeof a === 'number' ? Math.round(a) : a)).join(',')})`)),
      set: (target, key: string, value) => { target[key] = value; return true; },
    }) as unknown as InkContext;
    drawStrokes(ctx, [
      stroke,
      { tool: 'arrow', color: '#ffffff', w: 0.01, pts: [[0, 0], [1, 0]] },
      { tool: 'circle', color: '#ffffff', w: 0.01, pts: [[0, 0], [1, 1]] },
      { tool: 'brush', color: '#ffffff', w: 0.01, pts: [[0, 0], [0.5, 0.5], [1, 1]] },
      { tool: 'brush', color: '#ffffff', w: 0.01, pts: [[0, 0]] },
    ], 1000, 2000);
    expect(calls).toContain('strokeRect(100,200,300,800)');
    expect(calls).toContain('ellipse(500,1000,500,1000,0,0,6)');
    expect(calls.filter((c) => c === 'save()')).toHaveLength(4);
    expect(calls).toContain('fill()');
  });
});
