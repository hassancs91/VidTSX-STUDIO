// Setting tags from a card: shown at once, put back when main refuses.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { StudioProjectSummary } from '@shared/ipc/types';

vi.mock('react', async (importOriginal) => ({
  ...(await importOriginal<Record<string, unknown>>()),
  ...(await import('./hook-test-runtime')).fakeReact,
}));

const { useStudioProjects } = await import('./useStudioProjects');
const { renderHookOnce } = await import('./hook-test-runtime');

const project: StudioProjectSummary = {
  id: 'a', name: 'A', width: 1, height: 1, fps: 30, createdAt: '', updatedAt: '', assetCount: 0, folderPath: '', tags: ['old'],
};
const studioProjectTagsSet = vi.fn();

async function ready() {
  const view = renderHookOnce(useStudioProjects);
  await vi.waitFor(() => expect(view.rerender().status).toBe('ready'));
  return view;
}

beforeEach(() => {
  studioProjectTagsSet.mockReset();
  vi.stubGlobal('window', {
    addEventListener: () => undefined,
    removeEventListener: () => undefined,
    api: { studioProjectList: async () => ({ success: true, projects: [project], root: 'C:/p' }), studioProjectTagsSet },
  });
});
afterEach(() => vi.unstubAllGlobals());

describe('setTags', () => {
  it('shows the new tags before main answers, and keeps them', async () => {
    let answer: (res: unknown) => void = () => undefined;
    studioProjectTagsSet.mockReturnValue(new Promise((resolve) => (answer = resolve)));
    const view = await ready();
    const done = view.rerender().setTags('a', ['new']);
    expect(view.rerender().projects[0].tags).toEqual(['new']);
    answer({ success: true, tags: ['new'] });
    expect(await done).toBe(true);
    expect(studioProjectTagsSet).toHaveBeenCalledWith({ id: 'a', tags: ['new'] });
    expect(view.rerender()).toMatchObject({ error: null, projects: [{ tags: ['new'] }] });
  });

  it.each([
    ['refuses', () => studioProjectTagsSet.mockResolvedValue({ success: false, reason: 'failed', error: 'The tags could not be saved. Try again.' })],
    ['does not answer', () => studioProjectTagsSet.mockRejectedValue(new Error('raw detail'))],
  ])('goes back to the old tags with a plain message when main %s', async (_name, arrange) => {
    arrange();
    const view = await ready();
    expect(await view.rerender().setTags('a', ['new'])).toBe(false);
    expect(view.rerender()).toMatchObject({ error: 'The tags could not be saved. Try again.', projects: [{ tags: ['old'] }] });
  });
});
