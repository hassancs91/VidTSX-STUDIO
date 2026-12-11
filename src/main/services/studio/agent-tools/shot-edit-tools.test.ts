// edit_tsx_shot: the builder edits the shot's active version, a second edit in
// the same turn starts from the first one's result, and an unknown shot, a
// shot already building, a cancel and a failed build each answer plainly.
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { StudioToolContext } from './types';

vi.mock('electron', () => ({ app: { getPath: () => '.', isPackaged: false, getAppPath: () => '.' }, nativeImage: {} }));
const { edit, isRunning, ShotCancelledError } = vi.hoisted(() => {
  class ShotCancelledError extends Error {}
  return { edit: vi.fn(), isRunning: vi.fn(), ShotCancelledError };
});
vi.mock('../shot-generator', () => ({ shotGenerator: { edit, isRunning }, ShotCancelledError }));
vi.mock('../../agents/tools/composition-build', () => ({
  readResultImages: async (picked: Array<{ path: string }>) => ({
    stills: picked,
    images: picked.map((s) => ({ data: `IMG:${s.path}`, mimeType: 'image/jpeg' })),
  }),
}));

const { buildShotEditTools } = await import('./shot-edit-tools');

interface ToolLike {
  name: string;
  handler: (args: Record<string, unknown>, extra: unknown) => Promise<{ content: Array<{ type: string; text?: string; data?: string }>; isError?: boolean }>;
}

function setup(signal = new AbortController().signal) {
  const events: Array<Record<string, unknown>> = [];
  const ctx = {
    req: {
      projectId: 'p1',
      assets: [],
      shots: [
        { id: 'title', kind: 'title', activeVersion: 2, status: 'ready' },
        { id: 'broken', kind: 'overlay', activeVersion: 1, status: 'error' },
      ],
      reviewOpen: true,
      model: 'claude-sonnet-5-5',
    },
    signal,
    providerId: 'anthropic',
    emit: (e: Record<string, unknown>) => events.push(e),
    state: { proposalId: null, generatedShots: new Map(), importedAssets: new Map() },
  } as unknown as StudioToolContext;
  const tool = (buildShotEditTools(ctx) as unknown as ToolLike[])[0];
  return { events, tool };
}

const built = (version: number) => ({
  shot: { id: 'title', kind: 'title', activeVersion: version, status: 'ready' },
  build: { budget: 'quick', round: 1, checks: 1, finished: true, summary: 'Logo moved up.', stills: [{ round: 1, frame: 0, size: 'model', path: 'C:/s/f0.jpg' }] },
});

beforeEach(() => {
  edit.mockReset();
  isRunning.mockReset().mockReturnValue(false);
});

describe('edit_tsx_shot', () => {
  it('edits the active version, even while a review card is open, and returns the frames', async () => {
    edit.mockImplementation(async (req: { onProgress: (m: string, p: number) => void }) => {
      req.onProgress('Editing…', 10);
      return built(3);
    });
    const { events, tool } = setup();
    const res = await tool.handler({ shotId: 'title', instruction: 'Move the logo up 40 px', budget: 'quick' }, {});
    expect(edit.mock.calls[0][0]).toMatchObject({
      projectId: 'p1', shotId: 'title', activeVersion: 2, instruction: 'Move the logo up 40 px', budget: 'quick', providerId: 'anthropic', model: 'claude-sonnet-5-5',
    });
    expect(res.isError).toBeUndefined();
    expect(res.content[0].text).toContain('Shot "title" is now on v3 (was v2)');
    expect(res.content.some((c) => c.type === 'image')).toBe(true);
    expect(events.map((e) => e.kind)).toEqual(['tool', 'progress']);
  });

  it('starts a second edit in the same turn from the first one\'s version', async () => {
    edit.mockResolvedValueOnce(built(3)).mockResolvedValueOnce(built(4));
    const { tool } = setup();
    await tool.handler({ shotId: 'title', instruction: 'a' }, {});
    await tool.handler({ shotId: 'title', instruction: 'b' }, {});
    expect(edit.mock.calls[1][0].activeVersion).toBe(3);
  });

  it('refuses an unknown shot, a shot that is not ready, and a shot that is building', async () => {
    const { tool } = setup();
    for (const shotId of ['nope', 'broken']) {
      const res = await tool.handler({ shotId, instruction: 'x' }, {});
      expect(res.isError).toBe(true);
      expect(res.content[0].text).toContain('Unknown or not-ready shot id');
    }
    isRunning.mockReturnValue(true);
    const busy = await tool.handler({ shotId: 'title', instruction: 'x' }, {});
    expect(busy.isError).toBe(true);
    expect(busy.content[0].text).toContain('already building');
    expect(edit).not.toHaveBeenCalled();
  });

  it('answers a cancel as not an error, and a failed build as one, with the shot unchanged', async () => {
    const { tool } = setup();
    edit.mockRejectedValueOnce(new ShotCancelledError());
    const cancelled = await tool.handler({ shotId: 'title', instruction: 'x' }, {});
    expect(cancelled.isError).toBeUndefined();
    expect(cancelled.content[0].text).toContain('cancelled by the user');

    edit.mockRejectedValueOnce(new Error('The builder ran out of rounds.'));
    const failed = await tool.handler({ shotId: 'title', instruction: 'x' }, {});
    expect(failed.isError).toBe(true);
    expect(failed.content[0].text).toBe('The shot edit failed and the shot is unchanged: The builder ran out of rounds.');
    edit.mockResolvedValueOnce(built(3));
    await tool.handler({ shotId: 'title', instruction: 'y' }, {});
    expect(edit.mock.calls[2][0].activeVersion).toBe(2);
  });
});
