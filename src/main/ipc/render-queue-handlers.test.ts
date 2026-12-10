// The queue's IPC handlers with the service mocked: bad input is refused with
// a plain message and never reaches the queue; good input is passed on; a
// thrown error becomes a plain message.

import { describe, expect, it, vi, beforeEach } from 'vitest';
import type { IpcMainInvokeEvent } from 'electron';

const queue = { page: vi.fn(), move: vi.fn(), setPriority: vi.fn(), cancel: vi.fn(), retry: vi.fn(), clearFinished: vi.fn() };
const submitRenderJob = vi.fn();

vi.mock('../../logging/log-engine', () => ({
  logEngine: { createLogger: () => ({ debug: vi.fn(), info: vi.fn(), warn: vi.fn(), error: vi.fn() }) },
}));
vi.mock('../services/render-queue', () => ({
  getRenderQueue: () => queue,
  submitRenderJob: (...args: unknown[]) => submitRenderJob(...args),
}));

import {
  handleRenderQueueSubmit,
  handleRenderQueueList,
  handleRenderQueueCancel,
  handleRenderQueueRetry,
  handleRenderQueueClearFinished,
  handleRenderQueueMove,
  handleRenderQueueSetPriority,
} from './render-queue-handlers';

const evt = {} as IpcMainInvokeEvent;
const good = {
  filePath: 'D:/w/comp.tsx',
  fileName: 'comp.tsx',
  compositionId: 'Main',
  codec: 'h264',
  width: 1920,
  height: 1080,
  fps: 30,
};

beforeEach(() => {
  vi.clearAllMocks();
});

describe('render queue IPC', () => {
  it('submits a valid request and returns the job', async () => {
    submitRenderJob.mockResolvedValue({ id: 'u-1' });
    expect(await handleRenderQueueSubmit(evt, good)).toEqual({ success: true, job: { id: 'u-1' } });
    expect(submitRenderJob).toHaveBeenCalledWith(good);
  });

  it.each([
    [null, 'The render request is missing.'],
    [{ ...good, codec: 'avi' }, 'Pick a supported format.'],
    [{ ...good, width: 0 }, 'The width must be a whole number from 1 to 16384.'],
    [{ ...good, fps: '30' }, 'The frame rate must be from 1 to 240.'],
    [{ ...good, id: '../../etc' }, 'The job id is not valid.'],
    [{ ...good, source: 'outside' }, 'The job source is not valid.'],
    [{ ...good, inputProps: { big: 'x'.repeat(2 * 1024 * 1024 + 1) } }, 'The composition settings are too large (over 2 MB).'],
    [{ ...good, gpuBackend: 'quantum' }, 'The GPU backend is not valid.'],
    [{ ...good, kind: 'probe' }, 'The job kind must be render or still.'],
    [{ ...good, kind: 'still', stillFrame: -1 }, 'The still frame must be a whole number from 0.'],
  ])('refuses bad input %#', async (input, error) => {
    expect(await handleRenderQueueSubmit(evt, input)).toEqual({ success: false, error });
    expect(submitRenderJob).not.toHaveBeenCalled();
  });

  it('turns a thrown error into a plain message', async () => {
    submitRenderJob.mockRejectedValue(new Error('SQLITE_BUSY at C:\\stack'));
    const res = await handleRenderQueueSubmit(evt, good);
    expect(res.success).toBe(false);
    expect(res.error).not.toContain('SQLITE');
  });

  it('lists one page of jobs, and reports a read failure plainly', async () => {
    queue.page.mockReturnValueOnce({ jobs: [{ id: 'a' }], total: 120 });
    expect(await handleRenderQueueList(evt, { offset: 50, limit: 50 })).toEqual({ jobs: [{ id: 'a' }], total: 120, offset: 50 });
    expect(queue.page).toHaveBeenCalledWith(50, 50);
    queue.page.mockReturnValueOnce({ jobs: [], total: 0 });
    await handleRenderQueueList(evt, undefined);
    expect(queue.page).toHaveBeenLastCalledWith(0, 50);
    queue.page.mockImplementationOnce(() => {
      throw new Error('disk');
    });
    expect(await handleRenderQueueList(evt, {})).toEqual({
      jobs: [], total: 0, offset: 0, error: 'Could not read the render queue. See the log for details.',
    });
  });

  it('refuses a page over 100 rows: no request returns every row (T17)', async () => {
    expect(await handleRenderQueueList(evt, { limit: 100000 })).toMatchObject({ jobs: [], error: 'A page holds 1 to 100 renders.' });
    expect(queue.page).not.toHaveBeenCalled();
  });

  it('passes a move and a priority change on, and refuses bad input (T17)', async () => {
    queue.move.mockReturnValue({ success: true });
    queue.setPriority.mockReturnValue({ success: true });
    expect(await handleRenderQueueMove(evt, { id: 'a', direction: 'up' })).toEqual({ success: true });
    expect(queue.move).toHaveBeenCalledWith('a', 'up');
    expect(await handleRenderQueueSetPriority(evt, { id: 'a', priority: 0 })).toEqual({ success: true });
    expect(queue.setPriority).toHaveBeenCalledWith('a', 0);
    expect(await handleRenderQueueMove(evt, { id: 'a', direction: 'sideways' })).toEqual({ success: false, error: 'A render moves up or down.' });
    expect(await handleRenderQueueSetPriority(evt, { id: 'a', priority: 9 })).toEqual({ success: false, error: 'Priority must be high, normal or low.' });
    expect(queue.move).toHaveBeenCalledTimes(1);
  });

  it('a reorder save that fails shows a plain message', async () => {
    queue.move.mockImplementationOnce(() => {
      throw new Error('SQLITE_CONSTRAINT forced');
    });
    const res = await handleRenderQueueMove(evt, { id: 'a', direction: 'down' });
    expect(res).toEqual({ success: false, error: 'Could not move the render. See the log for details.' });
  });

  it('passes cancel and retry on, and refuses a bad id', async () => {
    queue.cancel.mockReturnValue({ success: true });
    queue.retry.mockResolvedValue({ success: false, error: 'Only a failed or cancelled render can be tried again.' });
    expect(await handleRenderQueueCancel(evt, { id: 'abc-1' })).toEqual({ success: true });
    expect(await handleRenderQueueRetry(evt, { id: 'abc-1' })).toEqual({
      success: false,
      error: 'Only a failed or cancelled render can be tried again.',
    });
    expect(await handleRenderQueueCancel(evt, { id: "1' OR 1=1" })).toEqual({ success: false, error: 'The job id is not valid.' });
    expect(await handleRenderQueueRetry(evt, {})).toEqual({ success: false, error: 'The job id is not valid.' });
    expect(queue.cancel).toHaveBeenCalledTimes(1);
  });

  it('clears finished jobs', async () => {
    queue.clearFinished.mockReturnValue(2);
    expect(await handleRenderQueueClearFinished()).toEqual({ success: true });
  });
});
