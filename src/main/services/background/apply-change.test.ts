import { describe, expect, it, vi } from 'vitest';
import { applyBackgroundChange, type ApplyChangeDeps } from './apply-change';
import { checkBackgroundChange, DEFAULT_BACKGROUND_SETTINGS } from './background-rules';
import type { LoginItemResult } from './login-item';

function setup(loginResult: LoginItemResult = { ok: true, registered: true, confirmed: true }) {
  let stored = { ...DEFAULT_BACKGROUND_SETTINGS };
  const loginItem = vi.fn(() => loginResult);
  const deps: ApplyChangeDeps = {
    current: () => stored,
    check: (change) => checkBackgroundChange(stored, change),
    write: (s) => {
      stored = s;
    },
    loginItem,
    log: { info: vi.fn(), error: vi.fn() },
  };
  return { deps, loginItem, stored: () => stored };
}

describe('apply a background change', () => {
  it('registers with Windows when Start with Windows turns on, then saves', () => {
    const t = setup();
    expect(applyBackgroundChange({ startWithWindows: true }, t.deps)).toMatchObject({ success: true, settings: { startWithWindows: true } });
    expect(t.loginItem).toHaveBeenCalledWith(true);
    expect(t.stored().startWithWindows).toBe(true);
  });

  it('does not touch Windows when only another setting changes', () => {
    const t = setup();
    applyBackgroundChange({ closeToTray: true }, t.deps);
    expect(t.loginItem).not.toHaveBeenCalled();
    expect(t.stored().closeToTray).toBe(true);
  });

  it('saves nothing when Windows refuses the entry', () => {
    const t = setup({ ok: false, error: 'Windows did not accept the start-up entry, so the app will not start with Windows.' });
    expect(applyBackgroundChange({ startWithWindows: true }, t.deps)).toEqual({ success: false, error: 'Windows did not accept the start-up entry, so the app will not start with Windows.' });
    expect(t.stored().startWithWindows).toBe(false);
  });

  it('keeps a change Windows did not confirm on read-back, and logs it', () => {
    const t = setup({ ok: true, registered: true, confirmed: false });
    expect(applyBackgroundChange({ startWithWindows: true }, t.deps)).toMatchObject({ success: true });
    expect(t.deps.log.error).toHaveBeenCalledWith(expect.stringContaining('did not confirm'), undefined, { startWithWindows: true });
  });

  it('saves nothing and calls nothing for a refused value', () => {
    const t = setup();
    expect(applyBackgroundChange({ startWithWindows: 'yes' }, t.deps)).toMatchObject({ success: false });
    expect(t.loginItem).not.toHaveBeenCalled();
    expect(t.stored()).toEqual(DEFAULT_BACKGROUND_SETTINGS);
  });
});
