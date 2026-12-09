import { describe, expect, it, vi } from 'vitest';
import { installPageCloseRoute } from './page-close-route';

describe('window.close() goes through main (T143)', () => {
  it("asks main to close the window instead of Chromium's direct close", async () => {
    const direct = vi.fn();
    const target = { close: direct };
    const askMain = vi.fn().mockResolvedValue({ success: true });
    const onFailed = vi.fn();
    installPageCloseRoute(target, askMain, onFailed);
    target.close();
    await vi.waitFor(() => expect(askMain).toHaveBeenCalledTimes(1));
    expect(direct).not.toHaveBeenCalled();
    expect(onFailed).not.toHaveBeenCalled();
  });

  it('a refused or failed request is reported and never throws', async () => {
    const target = { close: vi.fn() };
    const onFailed = vi.fn();
    installPageCloseRoute(target, vi.fn().mockResolvedValue({ success: false, error: 'This page has no window to close.' }), onFailed);
    expect(() => target.close()).not.toThrow();
    await vi.waitFor(() => expect(onFailed).toHaveBeenCalledWith('This page has no window to close.'));

    const onFailed2 = vi.fn();
    installPageCloseRoute(target, vi.fn().mockRejectedValue(new Error('No handler registered')), onFailed2);
    target.close();
    await vi.waitFor(() => expect(onFailed2).toHaveBeenCalledWith('No handler registered'));
  });
});
