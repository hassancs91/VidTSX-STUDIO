// "Restart & install" (T26): installs only when nothing is running, unless the
// user said "Install now" (force). Then the app shuts down cleanly (a running
// render goes back to the queue and runs again after the update) and quits
// into the installer. Pure over its deps, so it is tested without Electron.

import type { UpdaterInstallResponse, UpdaterState } from '../../../shared/ipc/types';

export interface InstallDeps {
  status(): UpdaterState['status'];
  /** Plain sentences, one per kind of work that a restart would stop. */
  blockers(): Promise<string[]>;
  setBlockers(blockers: string[]): void;
  setInstalling(on: boolean): void;
  /** Ordered teardown; puts running renders back to waiting. Never rejects. */
  shutdown(): Promise<void>;
  /** Shows a system notification just before quitting into the installer. */
  notifyInstalling?(): void | Promise<void>;
  quitAndInstall(): void;
  toUserMessage(error: unknown): string;
  log: { info(msg: string, ctx?: Record<string, unknown>): void; error(msg: string, err?: unknown, ctx?: Record<string, unknown>): void };
}

export async function runInstall(deps: InstallDeps, opts: { force: boolean }): Promise<UpdaterInstallResponse> {
  const status = deps.status();
  if (status === 'unsupported') return { success: false, reason: 'unsupported' };
  if (status !== 'downloaded') return { success: false, reason: 'not-ready' };

  const blockers = await deps.blockers();
  if (blockers.length > 0 && !opts.force) {
    deps.setBlockers(blockers);
    deps.log.info('Update waits: work is running', { blockers: blockers.join('; ') });
    return { success: false, reason: 'busy', blockers };
  }

  deps.setInstalling(true);
  deps.log.info(blockers.length > 0 ? 'Installing the update now, as asked, over running work' : 'Installing the update', {
    blockers: blockers.join('; '),
  });
  try {
    await deps.shutdown();
    try {
      await deps.notifyInstalling?.();
    } catch {
      // A notification failure must never stop the update from starting.
    }
    deps.quitAndInstall();
    return { success: true };
  } catch (error) {
    deps.setInstalling(false);
    deps.log.error('Install failed', error);
    return { success: false, error: deps.toUserMessage(error) };
  }
}
