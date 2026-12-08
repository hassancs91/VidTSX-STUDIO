import { describe, expect, it, vi } from 'vitest';
import { applyLoginItem, type LoginItemApi } from './login-item';

function fakeApi(opts: { ignores?: boolean } = {}) {
  let on = false;
  const api: LoginItemApi & { set: ReturnType<typeof vi.fn> } = {
    set: vi.fn((call: { openAtLogin: boolean }) => {
      if (!opts.ignores) on = call.openAtLogin;
    }),
    isOn: () => on,
  };
  return api;
}

describe('login item', () => {
  it('turning on registers, turning off removes (installed app)', () => {
    const api = fakeApi();
    expect(applyLoginItem(api, true, true, 'C:\\app.exe')).toEqual({ ok: true, registered: true });
    expect(api.set).toHaveBeenLastCalledWith(expect.objectContaining({ openAtLogin: true, path: 'C:\\app.exe', args: ['--vidtsx-autostart'] }));
    expect(applyLoginItem(api, false, true, 'C:\\app.exe')).toEqual({ ok: true, registered: false });
    expect(api.set).toHaveBeenLastCalledWith(expect.objectContaining({ openAtLogin: false }));
  });

  it('a development copy never calls Windows', () => {
    const api = fakeApi();
    expect(applyLoginItem(api, true, false, 'electron.exe')).toEqual({ ok: true, registered: false });
    expect(api.set).not.toHaveBeenCalled();
  });

  it('fails in plain words when Windows does not take the change', () => {
    const api = fakeApi({ ignores: true });
    const res = applyLoginItem(api, true, true, 'C:\\app.exe');
    expect(res).toEqual({ ok: false, error: 'Windows did not accept the start-up entry, so the app will not start with Windows.' });
  });
});
