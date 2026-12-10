import { describe, expect, it, vi } from 'vitest';
import { applyLoginItem, type LoginItemApi } from './login-item';

const EXE = 'C:/VidTSX/VidTSX Studio.exe';

function fakeApi(opts: { ignores?: boolean; throws?: boolean } = {}) {
  let on = false;
  const api: LoginItemApi & { set: ReturnType<typeof vi.fn> } = {
    set: vi.fn((call: { openAtLogin: boolean }) => {
      if (opts.throws) throw new Error('registry access denied');
      if (!opts.ignores) on = call.openAtLogin;
    }),
    isOn: () => ({ on, read: on ? 'Run value present' : 'Run value missing' }),
  };
  return api;
}

describe('login item', () => {
  it('turning on registers, turning off removes (installed app)', () => {
    const api = fakeApi();
    expect(applyLoginItem(api, true, true, EXE)).toEqual({ ok: true, registered: true, confirmed: true });
    expect(api.set).toHaveBeenLastCalledWith(expect.objectContaining({ openAtLogin: true, path: EXE, args: ['--vidtsx-autostart'], name: 'VidTSX Studio' }));
    expect(applyLoginItem(api, false, true, EXE)).toEqual({ ok: true, registered: false, confirmed: true });
    expect(api.set).toHaveBeenLastCalledWith(expect.objectContaining({ openAtLogin: false }));
  });

  it('a development copy never calls Windows', () => {
    const api = fakeApi();
    expect(applyLoginItem(api, true, false, 'electron.exe')).toEqual({ ok: true, registered: false, confirmed: true });
    expect(api.set).not.toHaveBeenCalled();
  });

  it('fails in plain words when Windows refuses the change', () => {
    expect(applyLoginItem(fakeApi({ throws: true }), true, true, EXE)).toEqual({
      ok: false,
      error: 'Windows did not accept the start-up entry, so the app will not start with Windows.',
    });
    expect(applyLoginItem(fakeApi({ throws: true }), false, true, EXE)).toMatchObject({ ok: false });
  });

  it('reports an unconfirmed read-back without failing', () => {
    expect(applyLoginItem(fakeApi({ ignores: true }), true, true, EXE)).toEqual({ ok: true, registered: true, confirmed: false, readBack: 'Run value missing' });
  });

  it('a read-back that throws is unconfirmed, not a failure', () => {
    const api: LoginItemApi = { set: () => undefined, isOn: () => { throw new Error('reg missing'); } };
    expect(applyLoginItem(api, true, true, EXE)).toEqual({ ok: true, registered: true, confirmed: false, readBack: 'the read-back failed' });
  });
});
