import { describe, expect, it, vi } from 'vitest';
import type { WebContents } from 'electron';

const electron = vi.hoisted(() => ({ fromWebContents: vi.fn() }));
vi.mock('electron', () => ({ BrowserWindow: { fromWebContents: electron.fromWebContents } }));
vi.mock('../../../logging/log-engine', () => ({
  logEngine: { createLogger: () => ({ warn: vi.fn(), info: vi.fn(), error: vi.fn() }) },
}));

import { closeWindowForPage } from './page-close';

const sender = {} as WebContents;

describe("the page's window.close() (T143)", () => {
  it("closes the page's window the way the X does (its close handlers run)", () => {
    const win = { isDestroyed: () => false, close: vi.fn() };
    electron.fromWebContents.mockReturnValue(win);
    expect(closeWindowForPage(sender)).toBe(true);
    expect(win.close).toHaveBeenCalledTimes(1);
  });

  it('a page with no window (or a window already gone) closes nothing', () => {
    electron.fromWebContents.mockReturnValue(null);
    expect(closeWindowForPage(sender)).toBe(false);
    const gone = { isDestroyed: () => true, close: vi.fn() };
    electron.fromWebContents.mockReturnValue(gone);
    expect(closeWindowForPage(sender)).toBe(false);
    expect(gone.close).not.toHaveBeenCalled();
  });
});
