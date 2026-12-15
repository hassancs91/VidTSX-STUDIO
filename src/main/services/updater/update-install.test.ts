import { readFileSync } from 'fs';
import { describe, expect, it, vi } from 'vitest';
import { runInstall, type InstallDeps } from './update-install';
import type { UpdaterState } from '../../../shared/ipc/types';

function deps(
  opts: {
    status?: UpdaterState['status'];
    blockers?: string[];
    shutdownThrows?: boolean;
    notifyThrows?: boolean;
  } = {},
) {
  const calls: string[] = [];
  const d: InstallDeps = {
    status: () => opts.status ?? 'downloaded',
    blockers: async () => opts.blockers ?? [],
    setBlockers: (b) => calls.push(`blockers:${b.join('|')}`),
    setInstalling: (on) => calls.push(`installing:${on}`),
    shutdown: async () => {
      calls.push('shutdown');
      if (opts.shutdownThrows) throw new Error('EPERM db');
    },
    notifyInstalling: () => {
      calls.push('notifyInstalling');
      if (opts.notifyThrows) throw new Error('notification unavailable');
    },
    quitAndInstall: () => calls.push('quitAndInstall'),
    toUserMessage: () => 'Plain message',
    log: { info: vi.fn(), error: vi.fn() },
  };
  return { d, calls };
}

describe('update install gate', () => {
  it('installs at once when nothing is running, notifying just before quit', async () => {
    const { d, calls } = deps();
    expect(await runInstall(d, { force: false })).toEqual({ success: true });
    expect(calls).toEqual(['installing:true', 'shutdown', 'notifyInstalling', 'quitAndInstall']);
  });

  it('still quits and installs if showing the notification throws', async () => {
    const { d, calls } = deps({ notifyThrows: true });
    expect(await runInstall(d, { force: false })).toEqual({ success: true });
    expect(calls).toEqual(['installing:true', 'shutdown', 'notifyInstalling', 'quitAndInstall']);
  });

  it('waits while a render runs, and says why', async () => {
    const { d, calls } = deps({ blockers: ['1 render in progress'] });
    expect(await runInstall(d, { force: false })).toEqual({ success: false, reason: 'busy', blockers: ['1 render in progress'] });
    expect(calls).toEqual(['blockers:1 render in progress']);
  });

  it('"Install now" installs over a running render (shut down first)', async () => {
    const { d, calls } = deps({ blockers: ['1 render in progress'] });
    expect(await runInstall(d, { force: true })).toEqual({ success: true });
    expect(calls).toEqual(['installing:true', 'shutdown', 'notifyInstalling', 'quitAndInstall']);
  });

  it('refuses when no update is ready or updates are unsupported', async () => {
    expect(await runInstall(deps({ status: 'available' }).d, { force: true })).toEqual({ success: false, reason: 'not-ready' });
    expect(await runInstall(deps({ status: 'unsupported' }).d, { force: true })).toEqual({ success: false, reason: 'unsupported' });
  });

  it('a failed shutdown un-marks installing, does not notify, and returns a plain message', async () => {
    const { d, calls } = deps({ shutdownThrows: true });
    expect(await runInstall(d, { force: false })).toEqual({ success: false, error: 'Plain message' });
    expect(calls).toEqual(['installing:true', 'shutdown', 'installing:false']);
    expect(d.log.error).toHaveBeenCalled();
  });

  it('keeps the honest wait time in the confirm dialog and NSIS update hooks in installer.nsh', () => {
    const dialog = readFileSync('src/renderer/components/UpdateInstallConfirm.tsx', 'utf8');
    expect(dialog).toContain('opens again by itself');
    expect(dialog).toContain('up to 10 on a slower computer');

    const nsh = readFileSync('resources/installer.nsh', 'utf8');
    const nshCode = nsh.replace(/^;.*$/gm, '');
    expect(nshCode).toContain('!macro customInstallMode');
    expect(nshCode).toContain('!macro customInstall');
    expect(nshCode).toContain('!macro customUnInstall');
    expect(nshCode).toContain('${isUpdated}');
    expect(nshCode).toContain('${StdUtils.ExecShellAsUser} $0 "$launchLink" "open" "--updated"');
    expect(nshCode).not.toContain('!insertmacro StartApp');
    expect(nshCode).toContain('!insertmacro quitSuccess');
  });
});
