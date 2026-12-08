import { beforeEach, describe, expect, it, vi } from 'vitest';

const service = vi.hoisted(() => ({ get: vi.fn(), set: vi.fn() }));
vi.mock('../services/background', () => ({ getBackgroundSettings: service.get, setBackgroundSettings: service.set, canStartWithWindows: () => false }));
vi.mock('../../logging/log-engine', () => ({ logEngine: { createLogger: () => ({ error: vi.fn(), info: vi.fn() }) } }));

import { handleBackgroundSettingsGet, handleBackgroundSettingsSet } from './background-handlers';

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
});
