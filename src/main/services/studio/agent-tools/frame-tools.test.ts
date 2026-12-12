// view_frames through its real tool handler, the project load and the ffmpeg
// grab mocked: pictures with their times from an asset and from the timeline,
// and every failure as a plain tool error.
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { StudioProject } from '../../../../shared/types/studio';
import type { StudioToolContext } from './types';

const loadProject = vi.fn();
const grabFrameView = vi.fn();
const renderCompositeViews = vi.fn();
vi.mock('../composite-views', () => ({ renderCompositeViews }));
vi.mock('../project-store', () => ({ loadProject }));
vi.mock('../../../utils/paths', () => ({ getTempDir: () => 'tmp', ensureTempDir: async () => undefined }));
vi.mock('../../media/ffmpeg-run', () => ({ runFfmpeg: vi.fn(), toFfmpegPath: (p: string) => p }));
vi.mock('../../../../logging/log-engine', () => ({
  logEngine: { createLogger: () => ({ info: () => undefined, warn: () => undefined, error: () => undefined }) },
}));
vi.mock('../frame-views', async (original) => ({ ...(await original<Record<string, unknown>>()), grabFrameView }));

const { buildFrameTools } = await import('./frame-tools');

interface Block {
  type: string;
  text?: string;
  data?: string;
  mimeType?: string;
}
interface ToolLike {
  name: string;
  handler: (args: Record<string, unknown>, extra: unknown) => Promise<{ content: Block[]; isError?: boolean }>;
}

const PROJECT = {
  id: 'p1',
  settings: { width: 1920, height: 1080, fps: 30, agent: {} },
  assets: [
    { id: 'screen', kind: 'video', path: 'C:\\media\\screen.mp4', probe: { duration: 12, width: 1920, height: 1080, hasAudio: false } },
    { id: 'music', kind: 'audio', path: 'C:\\media\\music.mp3', probe: { duration: 60, hasAudio: true } },
  ],
  shots: [],
  timeline: {
    tracks: [{ id: 'v1', kind: 'video', name: 'Main', clips: [{ id: 'a', kind: 'video', assetId: 'screen', timelineStart: 0, duration: 4, sourceIn: 2 }] }],
  },
} as unknown as StudioProject;

function setup() {
  const events: Array<Record<string, unknown>> = [];
  const abort = new AbortController();
  const ctx = {
    req: { projectId: 'p1', assets: [], shots: [], reviewOpen: true },
    signal: abort.signal,
    emit: (e: Record<string, unknown>) => events.push(e),
    state: { proposalId: null, generatedShots: new Map(), importedAssets: new Map() },
  } as unknown as StudioToolContext;
  const tool = (buildFrameTools(ctx) as unknown as ToolLike[])[0];
  return { events, tool, abort };
}

beforeEach(() => {
  loadProject.mockReset().mockResolvedValue(PROJECT);
  grabFrameView.mockReset().mockResolvedValue(Buffer.from('JPEG'));
  renderCompositeViews.mockReset().mockImplementation(async (_p: unknown, seconds: number[]) => seconds.map((s) => Buffer.from(`WHOLE${s}`)));
});

describe('view_frames', () => {
  it('shows a spread of an asset, each picture after its source time, also while a review is open', async () => {
    const { events, tool } = setup();
    const res = await tool.handler({ assetId: 'screen', from: 2, to: 4, count: 3 }, {});
    expect(res.isError).toBeUndefined();
    expect(res.content.map((c) => c.type)).toEqual(['text', 'image', 'text', 'image', 'text', 'image', 'text']);
    expect(res.content[0].text).toBe('Frame 1 of 3: 0:02.00 (2.000 s) into screen.mp4');
    expect(res.content[2].text).toBe('Frame 2 of 3: 0:03.00 (3.000 s) into screen.mp4');
    expect(res.content[1]).toEqual({ type: 'image', data: Buffer.from('JPEG').toString('base64'), mimeType: 'image/jpeg' });
    expect(res.content[6].text).toContain('exact: true');
    expect(grabFrameView.mock.calls.map((c) => c[1])).toEqual([2, 3, 4]);
    expect(events[0]).toMatchObject({ kind: 'tool', tool: 'view_frames', detail: '3 frames, 0:02.00–0:04.00' });
  });

  it('shows the timeline as the footage playing there, with its asset and source time', async () => {
    const { tool } = setup();
    const res = await tool.handler({ from: 1, to: 6, count: 2 }, {});
    expect(res.content[0].text).toBe('Frame 1 of 2: timeline 0:01.00 = screen.mp4 (asset "screen") at source 3.000 s');
    expect(res.content[1].type).toBe('image');
    expect(res.content[2].text).toBe('Frame 2 of 2: timeline 0:06.00: no footage or image plays here');
    expect(grabFrameView).toHaveBeenCalledTimes(1);
    expect(grabFrameView.mock.calls[0][1]).toBe(3);
  });

  const WITH_SHOT = {
    ...PROJECT,
    shots: [{ id: 'title', name: 'Title card' }],
    timeline: {
      tracks: [
        { id: 'v2', kind: 'overlay', name: 'Shots', clips: [{ id: 's', kind: 'tsx', timelineStart: 1, duration: 1.5, tsx: { shotId: 'title', mode: 'overlay' } }, { id: 's2', kind: 'tsx', timelineStart: 5, duration: 2, tsx: { shotId: 'title', mode: 'cutaway' } }] },
        ...PROJECT.timeline.tracks,
      ],
    },
  } as unknown as StudioProject;

  it('draws the timeline as the viewer sees it where a shot plays, in one render, and grabs the plain footage elsewhere', async () => {
    loadProject.mockResolvedValue(WITH_SHOT);
    const { events, tool } = setup();
    const res = await tool.handler({ from: 0, to: 6, count: 4 }, {});
    expect(renderCompositeViews).toHaveBeenCalledTimes(1);
    expect(renderCompositeViews.mock.calls[0][1]).toEqual([2, 6]);
    expect(res.content[0].text).toBe('Frame 1 of 4: timeline 0:00.00 = screen.mp4 (asset "screen") at source 2.000 s');
    expect(res.content[2].text).toBe('Frame 2 of 4: timeline 0:02.00 = screen.mp4 (asset "screen") at source 4.000 s; drawn as the viewer sees it, with shot "Title card"');
    expect(res.content[3].data).toBe(Buffer.from('WHOLE2').toString('base64'));
    expect(res.content[4].text).toBe('Frame 3 of 4: timeline 0:04.00: no footage or image plays here');
    expect(res.content[5].text).toBe('Frame 4 of 4: timeline 0:06.00: no footage or image plays here; drawn as the viewer sees it, with shot "Title card"');
    expect(res.content[6].data).toBe(Buffer.from('WHOLE6').toString('base64'));
    expect(grabFrameView).toHaveBeenCalledTimes(1);
    expect(events.some((e) => e.kind === 'progress' && e.message === 'Drawing 2 timeline pictures…')).toBe(true);
  });

  it('shows the bare footage when asked to, and names what is not drawn', async () => {
    loadProject.mockResolvedValue(WITH_SHOT);
    const { tool } = setup();
    const res = await tool.handler({ at: 2, footageOnly: true }, {});
    expect(renderCompositeViews).not.toHaveBeenCalled();
    expect(res.content[0].text).toBe('Frame 1 of 1: timeline 0:02.00 = screen.mp4 (asset "screen") at source 4.000 s; on screen but not drawn: shot "Title card"');
    expect(res.content[1].data).toBe(Buffer.from('JPEG').toString('base64'));
  });

  it('falls back to the footage when the timeline picture cannot be rendered, without the raw error', async () => {
    loadProject.mockResolvedValue(WITH_SHOT);
    renderCompositeViews.mockRejectedValue(new Error('Bundling the timeline failed: webpack C:\\x'));
    const { tool } = setup();
    const res = await tool.handler({ at: 2 }, {});
    expect(res.isError).toBeUndefined();
    expect(res.content[0].text).toContain('on screen but not drawn: shot "Title card"');
    expect(res.content[1].type).toBe('image');
    expect(JSON.stringify(res.content)).not.toContain('webpack');
  });

  it('says how long a bare frame lasts in its file', async () => {
    const [screen, ...rest] = PROJECT.assets;
    loadProject.mockResolvedValue({ ...PROJECT, assets: [{ ...screen, probe: { ...screen.probe, fps: 25 } }, ...rest] });
    const { tool } = setup();
    const res = await tool.handler({ assetId: 'screen', at: 3.03 }, {});
    expect(res.content[0].text).toBe('Frame 1 of 1: 0:03.03 (3.030 s) into screen.mp4; this frame lasts from 3.000 to 3.040 s in the file');
  });

  it('never asks for the timeline picture inside one asset', async () => {
    loadProject.mockResolvedValue(WITH_SHOT);
    const { tool } = setup();
    await tool.handler({ assetId: 'screen', at: 3 }, {});
    expect(renderCompositeViews).not.toHaveBeenCalled();
  });

  it('keeps the last frame of a spread inside the file', async () => {
    const { tool } = setup();
    await tool.handler({ assetId: 'screen', from: 10, to: 14, count: 2 }, {});
    expect(grabFrameView.mock.calls.map((c) => c[1])).toEqual([10, 12]);
  });

  it.each([
    ['an unknown asset', { assetId: 'nope', at: 1 }, 'Unknown asset id nope'],
    ['a sound file', { assetId: 'music', at: 1 }, 'sound only'],
    ['a time past the end of the file', { assetId: 'screen', at: 40 }, 'past its end'],
    ['a request with no time', { assetId: 'screen' }, 'Give `at`'],
    ['a range backwards', { from: 5, to: 2 }, 'must be after'],
  ])('refuses %s', async (_name, args, said) => {
    const { tool } = setup();
    const res = await tool.handler(args, {});
    expect(res.isError).toBe(true);
    expect(res.content[0].text).toContain(said);
    expect(grabFrameView).not.toHaveBeenCalled();
  });

  it('says which frame could not be read and still shows the others', async () => {
    const { tool } = setup();
    grabFrameView.mockRejectedValueOnce(new Error('ffmpeg exited with code 1: C:\\media\\screen.mp4: Invalid data'));
    const res = await tool.handler({ assetId: 'screen', from: 0, to: 1, count: 2 }, {});
    expect(res.isError).toBeUndefined();
    expect(res.content[0].text).toBe('Frame 1 of 2: 0:00.00 (0.000 s) into screen.mp4 — this frame could not be read from the file.');
    expect(res.content[2].type).toBe('image');
  });

  it('is an error when no picture at all could be shown, or the project cannot be read', async () => {
    const { tool } = setup();
    grabFrameView.mockRejectedValue(new Error('ffmpeg exited with code 1'));
    const none = await tool.handler({ assetId: 'screen', at: 1 }, {});
    expect(none.isError).toBe(true);
    expect(none.content[0].text).toContain('No picture could be shown');
    expect(none.content[0].text).not.toContain('ffmpeg');

    const gap = await tool.handler({ at: 30 }, {});
    expect(gap.isError).toBe(true);
    expect(gap.content[0].text).toContain('no footage or image plays here');

    loadProject.mockRejectedValue(new Error('project.json is missing'));
    const lost = await tool.handler({ at: 1 }, {});
    expect(lost.isError).toBe(true);
    expect(lost.content[0].text).toContain('Could not read the project');
  });

  it('stops when the turn is cancelled', async () => {
    const { tool, abort } = setup();
    abort.abort();
    const res = await tool.handler({ assetId: 'screen', at: 1 }, {});
    expect(res.isError).toBe(true);
    expect(res.content[0].text).toBe('Cancelled.');
  });
});
