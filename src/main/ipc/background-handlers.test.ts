import { beforeEach, describe, expect, it, vi } from 'vitest';

const service = vi.hoisted(() => ({ get: vi.fn(), set: vi.fn(), closeForPage: vi.fn() }));
vi.mock('../services/background', () => ({ getBackgroundSettings: service.get, setBackgroundSettings: service.set, canStartWithWindows: () => false }));
vi.mock('../services/background/page-close', () => ({ closeWindowForPage: service.closeForPage }));
vi.mock('../../logging/log-engine', () => ({ logEngine: { createLogger: () => ({ error: vi.fn(), info: vi.fn() }) } }));

import { handleBackgroundSettingsGet, handleBackgroundSettingsSet, handleBackgroundWindowClose } from './background-handlers';

const event = {} as Parameters<typeof handleBackgroundSettingsSet>[0];

describe('background settings IPC', () => {
  beforeEach(() => vi.clearAllMocks());

  it('reads and saves through the service', async () => {
    service.get.mockReturnValue({ closeToTray: false });
    service.set.mockResolvedValue({ success: true, settings: { closeToTray: true } });
    expect(await handleBackgroundSettingsGet()).toEqual({ success: true, settings: { closeToTray: false }, canStartWithWindows: false });
    expect(await handleBackgroundSettingsSet(event, { closeToTray: true })).toEqual({ success: true, settings: { closeToTray: true }, canStartWithWindows: false });
  });

  it('turns a thrown error into a plain message', async () => {
    service.get.mockImplementation(() => { throw new Error('SQLITE_CORRUPT at /secret/path'); });
    service.set.mockRejectedValue(new Error('SQLITE_BUSY'));
    const read = await handleBackgroundSettingsGet();
    const save = await handleBackgroundSettingsSet(event, { closeToTray: true });
    expect(read).toEqual({ success: false, error: 'Could not read the background settings. See the log for details.' });
    expect(save.error).not.toContain('SQLITE');
  });

  it("closes the page's window through the service (T143)", async () => {
    service.closeForPage.mockReturnValue(true);
    expect(await handleBackgroundWindowClose(event)).toEqual({ success: true });
  });

  it('a page with no window, or a failing close, gets a plain message (T143)', async () => {
    service.closeForPage.mockReturnValue(false);
    expect(await handleBackgroundWindowClose(event)).toEqual({ success: false, error: 'This page has no window to close.' });
    service.closeForPage.mockImplementation(() => { throw new Error('Object has been destroyed at C:/x'); });
    const failed = await handleBackgroundWindowClose(event);
    expect(failed).toEqual({ success: false, error: 'Could not close the window. See the log for details.' });
  });
});
