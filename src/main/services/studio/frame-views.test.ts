// The pure half of the assistant's look at the footage: which moments a
// request samples, which file plays under a moment of the timeline, and the
// ffmpeg arguments of one small frame.
import { describe, expect, it, vi } from 'vitest';
import type { StudioClip, StudioMediaAsset, StudioTimeline } from '../../../shared/types/studio';

vi.mock('../../utils/paths', () => ({ getTempDir: () => 'tmp', ensureTempDir: async () => undefined }));
vi.mock('../media/ffmpeg-run', () => ({ runFfmpeg: vi.fn(), toFfmpegPath: (p: string) => p.replace(/\\/g, '/') }));

const { frameViewArgs, frameViewSize, frameViewSpan, frameViewTimes, onScreenBesidesFootage, timelinePictureAt, FRAME_VIEW_MAX } = await import('./frame-views');

const asset = (over: Partial<StudioMediaAsset> & { id: string }): StudioMediaAsset =>
  ({ kind: 'video', path: `C:\\media\\${over.id}.mp4`, probe: { duration: 20, width: 1920, height: 1080, hasAudio: false }, ...over }) as StudioMediaAsset;
const clip = (over: Partial<StudioClip> & { id: string }): StudioClip => ({ kind: 'video', timelineStart: 0, duration: 10, ...over });

describe('frameViewTimes', () => {
  it('gives one moment, or a spread with both ends in it', () => {
    expect(frameViewTimes({ at: 3.14159 })).toEqual([3.142]);
    expect(frameViewTimes({ from: 2, to: 4, count: 5 })).toEqual([2, 2.5, 3, 3.5, 4]);
    expect(frameViewTimes({ from: 0, to: 10 })).toHaveLength(6);
    expect(frameViewTimes({ from: 0, to: 10, count: 500 })).toHaveLength(FRAME_VIEW_MAX);
  });

  it.each([
    ['nothing', {}],
    ['only a start', { from: 2 }],
    ['a range backwards', { from: 5, to: 5 }],
    ['one frame and a spread at once', { at: 1, from: 0, to: 2 }],
  ])('refuses %s with a sentence', (_name, input) => {
    expect(typeof frameViewTimes(input)).toBe('string');
  });
});

describe('timelinePictureAt', () => {
  const talk = asset({ id: 'talk' });
  const timeline: StudioTimeline = {
    tracks: [
      { id: 'v2', kind: 'overlay', name: 'Shots', clips: [clip({ id: 's', kind: 'tsx', timelineStart: 1, duration: 2, tsx: { shotId: 'title', mode: 'overlay' } })] },
      { id: 'v1', kind: 'video', name: 'Main', clips: [clip({ id: 'a', assetId: 'talk', timelineStart: 0, duration: 4, sourceIn: 6, speed: 2 }), clip({ id: 'gone', assetId: 'lost', timelineStart: 8, duration: 2 })] },
      { id: 'a1', kind: 'audio', name: 'Music', clips: [clip({ id: 'm', kind: 'audio', assetId: 'music', duration: 30 })] },
    ],
  };

  it('names the footage under a moment with the time inside its file, and the shots over it', () => {
    expect(timelinePictureAt(timeline, [talk], [{ id: 'title', name: 'Title card' }], 1.5)).toEqual({ asset: talk, sourceSeconds: 9, shots: ['Title card'] });
  });

  it('finds no picture over a gap, over sound only, or for an asset that is not in the project', () => {
    expect(timelinePictureAt(timeline, [talk], [], 5)).toEqual({ shots: [] });
    expect(timelinePictureAt(timeline, [talk], [], 9)).toEqual({ shots: [] });
  });

  it('leaves a hidden lane out', () => {
    const hidden: StudioTimeline = { tracks: timeline.tracks.map((t) => (t.id === 'v1' ? { ...t, hidden: true } : t)) };
    expect(timelinePictureAt(hidden, [talk], [], 1.5).asset).toBeUndefined();
  });
});

describe('onScreenBesidesFootage', () => {
  const main = (clips: StudioClip[]): StudioTimeline => ({ tracks: [{ id: 'v1', kind: 'video', name: 'Main', clips }] });
  const shot: StudioTimeline['tracks'][number] = { id: 'v2', kind: 'overlay', name: 'Shots', clips: [clip({ id: 's', kind: 'tsx', timelineStart: 1, duration: 2, tsx: { shotId: 'title', mode: 'overlay' } })] };

  it('finds nothing over one plain piece of footage, over a gap, or over sound', () => {
    const plain = main([clip({ id: 'a', assetId: 'talk' })]);
    expect(onScreenBesidesFootage(plain, [], false, 2)).toEqual([]);
    expect(onScreenBesidesFootage(plain, [], true, 12)).toEqual([]);
    expect(onScreenBesidesFootage({ tracks: [{ id: 'a1', kind: 'audio', name: 'Music', clips: [clip({ id: 'm', kind: 'audio' })] }] }, [], false, 2)).toEqual([]);
  });

  it('names a shot, also one that plays over no footage, and not one on a hidden lane', () => {
    const both = { tracks: [shot, ...main([clip({ id: 'a', assetId: 'talk' })]).tracks] };
    expect(onScreenBesidesFootage(both, [{ id: 'title', name: 'Title card' }], false, 1.5)).toEqual(['shot "Title card"']);
    expect(onScreenBesidesFootage(both, [], false, 4)).toEqual([]);
    expect(onScreenBesidesFootage({ tracks: [shot] }, [], false, 1.5)).toEqual(['shot "title"']);
    expect(onScreenBesidesFootage({ tracks: [{ ...shot, hidden: true }] }, [], false, 1.5)).toEqual([]);
  });

  it('names captions, a second layer, a filter, a moved clip and a transition', () => {
    const busy: StudioTimeline = {
      tracks: [
        { id: 'v2', kind: 'video', name: 'B-roll', clips: [clip({ id: 'b', assetId: 'broll', transform: { scale: 0.5 } as StudioClip['transform'] })] },
        { id: 'v1', kind: 'video', name: 'Main', clips: [clip({ id: 'a', assetId: 'talk', effects: [{ id: 'e' }] as unknown as StudioClip['effects'], transitionOut: { kind: 'core/push-left', duration: 1 } as StudioClip['transitionOut'] })] },
      ],
    };
    expect(onScreenBesidesFootage(busy, [], true, 9.8)).toEqual(['a second picture layer', 'a filter or effect', 'a moved or resized clip', 'a transition', 'captions']);
    // The second half of a transition lies after the clip's end.
    expect(onScreenBesidesFootage(main([clip({ id: 'a', assetId: 'talk', transitionOut: { kind: 'core/push-left', duration: 1 } as StudioClip['transitionOut'] }), clip({ id: 'n', assetId: 'talk', timelineStart: 10 })]), [], false, 10.3)).toEqual(['a transition']);
  });
});

describe('one small frame', () => {
  it('scales the longest side down and keeps small pictures as they are', () => {
    expect(frameViewSize(1920, 1080)).toEqual({ width: 768, height: 432 });
    expect(frameViewSize(1080, 1920)).toEqual({ width: 432, height: 768 });
    expect(frameViewSize(640, 360)).toEqual({ width: 640, height: 360 });
    expect(frameViewSize(0, 0)).toBeNull();
  });

  // Frame 2112 of a 30 fps file starts at 70.400 s; 2111 plays until then.
  it.each([
    ['between two frames', 70.368, '70.338', { start: 70.367, end: 70.4 }],
    ['late in a frame', 70.39, '70.360', { start: 70.367, end: 70.4 }],
    ['on the frame itself', 70.4, '70.370', { start: 70.4, end: 70.433 }],
    ['on a start rounded down', 70.333, '70.303', { start: 70.333, end: 70.367 }],
    ['at the beginning', 0, '0.000', { start: 0, end: 0.033 }],
  ])('asks for the frame playing at the moment, %s', (_name, at, seek, span) => {
    const video = asset({ id: 'talk', probe: { duration: 90, fps: 30, hasAudio: false } });
    expect(frameViewArgs(video, at, 'f.jpg').slice(0, 2)).toEqual(['-ss', seek]);
    expect(frameViewSpan(video, at)).toEqual(span);
  });

  it('claims no frame times without a frame rate or for an image', () => {
    expect(frameViewSpan(asset({ id: 'talk' }), 3)).toBeNull();
    expect(frameViewSpan(asset({ id: 'photo', kind: 'image', probe: { duration: 0, fps: 25, hasAudio: false } }), 3)).toBeNull();
  });

  it('seeks a video before the input and reads an image as it is', () => {
    expect(frameViewArgs(asset({ id: 'talk' }), 3.5, 'C:\\tmp\\f.jpg')).toEqual([
      '-ss', '3.500', '-i', 'C:/media/talk.mp4', '-frames:v', '1', '-vf', 'scale=768:432', '-q:v', '5', 'C:/tmp/f.jpg',
    ]);
    const photo = asset({ id: 'photo', kind: 'image', probe: { duration: 0, hasAudio: false } });
    expect(frameViewArgs(photo, 3.5, 'f.jpg')).toEqual(['-i', 'C:/media/photo.mp4', '-frames:v', '1', '-q:v', '5', 'f.jpg']);
  });
});
