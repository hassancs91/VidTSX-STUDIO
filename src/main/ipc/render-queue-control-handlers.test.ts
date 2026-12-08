// Pause / resume IPC (T18) with the queue mocked: only a true/false reaches
// the queue; anything else is refused in plain words; a throw is a plain message.
import { describe, expect, it, vi, beforeEach } from 'vitest';
import type { IpcMainInvokeEvent } from 'electron';

const queue = { setPaused: vi.fn(), startNow: vi.fn() };
vi.mock('../../logging/log-engine', () => ({
  logEngine: { createLogger: () => ({ debug: vi.fn(), info: vi.fn(), warn: vi.fn(), error: vi.fn() }) },
}));
vi.mock('../services/render-queue', () => ({ getRenderQueue: () => queue }));

import { handleRenderQueueSetPaused, handleRenderQueueStartNow } from './render-queue-control-handlers';

const evt = {} as IpcMainInvokeEvent;

beforeEach(() => {
  queue.setPaused.mockReset().mockReturnValue({ success: true });
  queue.startNow.mockReset().mockReturnValue({ success: true });
});

describe('handleRenderQueueSetPaused (T18)', () => {
  it('passes true and false on', async () => {
    expect(await handleRenderQueueSetPaused(evt, { paused: true })).toEqual({ success: true });
    expect(await handleRenderQueueSetPaused(evt, { paused: false })).toEqual({ success: true });
    expect(queue.setPaused.mock.calls).toEqual([[true], [false]]);
  });

  it.each([null, 'x', {}, { paused: 'yes' }, { paused: 1 }])('refuses %j', async (bad) => {
    const res = await handleRenderQueueSetPaused(evt, bad);
    expect(res).toEqual({ success: false, error: 'Say whether the queue should be paused (true or false).' });
    expect(queue.setPaused).not.toHaveBeenCalled();
  });

  it('turns a throw into a plain message', async () => {
    queue.setPaused.mockImplementation(() => {
      throw new Error('SQLITE_BUSY');
    });
    expect(await handleRenderQueueSetPaused(evt, { paused: true })).toEqual({
      success: false,
      error: 'Could not pause or resume the queue. See the log for details.',
    });
  });
});

describe('handleRenderQueueStartNow (T19)', () => {
  it('passes a valid id on and returns the queue answer', async () => {
    expect(await handleRenderQueueStartNow(evt, { id: 'job-1' })).toEqual({ success: true });
    expect(queue.startNow).toHaveBeenCalledWith('job-1');
  });

  it.each([null, 'job-1', {}, { id: 7 }, { id: "x'; DROP TABLE jobs;--" }, { id: 'a'.repeat(129) }])('refuses %j', async (bad) => {
    expect(await handleRenderQueueStartNow(evt, bad)).toMatchObject({ success: false });
    expect(queue.startNow).not.toHaveBeenCalled();
  });

  it('turns a throw into a plain message', async () => {
    queue.startNow.mockImplementation(() => {
      throw new Error('boom');
    });
    expect(await handleRenderQueueStartNow(evt, { id: 'a' })).toEqual({
      success: false,
      error: 'Could not start the render now. See the log for details.',
    });
  });
});
