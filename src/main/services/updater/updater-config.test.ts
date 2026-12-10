import { describe, expect, it, vi } from 'vitest';
import { NsisUpdater, type Logger } from 'electron-updater';
import { configureAutoUpdater, type ConfigurableUpdater } from './updater-config';

// N1: every update download logged electron-updater's warning
// "disableWebInstaller is set to false…". We ship the full NSIS installer only
// (electron-builder.yml win.target = nsis, never nsis-web), so the flag must be on.

function freshUpdater(): ConfigurableUpdater {
  // electron-updater's own defaults (AppUpdater constructor).
  return {
    logger: null,
    autoDownload: true,
    autoInstallOnAppQuit: true,
    allowPrerelease: false,
    disableWebInstaller: false,
    forceDevUpdateConfig: false,
  };
}

function silentLogger(): Logger {
  return { info: vi.fn(), warn: vi.fn(), error: vi.fn() };
}

/**
 * Runs electron-updater's REAL NsisUpdater download task against stubs: no
 * Electron, no network (the "download" is a mock), no signature check.
 * `packageFile` non-null = what a web-installer release (nsis-web) looks like.
 */
async function runNsisDownloadTask(disableWebInstaller: boolean, webInstaller = false) {
  const warn = vi.fn();
  const download = vi.fn(async () => 'downloaded');
  const fileInfo = {
    url: new URL('https://updates.example.invalid/VidTSX-Setup-9.9.9.exe'),
    info: { url: 'VidTSX-Setup-9.9.9.exe', sha512: 'x' },
    packageInfo: webInstaller ? { path: 'https://updates.example.invalid/pkg.7z', sha512: 'y' } : undefined,
  };
  const fake = {
    _logger: { info: vi.fn(), warn, error: vi.fn() },
    httpExecutor: { download },
    verifySignature: async () => null,
    executeDownload: async (args: {
      task: (dest: string, opts: unknown, packageFile: string | null, cleanup: () => Promise<void>) => Promise<void>;
    }) => {
      await args.task('C:/tmp/update.exe', {}, webInstaller ? 'C:/tmp/pkg.7z' : null, async () => undefined);
    },
  };
  const options = {
    updateInfoAndProvider: { info: { version: '9.9.9' }, provider: { resolveFiles: () => [fileInfo] } },
    requestHeaders: {},
    cancellationToken: undefined,
    disableWebInstaller,
    disableDifferentialDownload: true,
  };
  const doDownloadUpdate = (NsisUpdater.prototype as unknown as {
    doDownloadUpdate: (this: unknown, opts: unknown) => Promise<unknown>;
  }).doDownloadUpdate;
  const result = doDownloadUpdate.call(fake, options);
  return { result, warn, download };
}

function webInstallerWarnings(warn: ReturnType<typeof vi.fn>): unknown[] {
  return warn.mock.calls.filter(([message]) => /disableWebInstaller/.test(String(message)));
}

describe('configureAutoUpdater', () => {
  it('turns the web installer off (N1) and keeps our own download/install policy', () => {
    const updater = freshUpdater();
    const logger = silentLogger();
    configureAutoUpdater(updater, { channel: 'stable', devUpdateForced: false, logger });
    expect(updater.disableWebInstaller).toBe(true);
    expect(updater.autoDownload).toBe(false);
    expect(updater.autoInstallOnAppQuit).toBe(true);
    expect(updater.allowPrerelease).toBe(false);
    expect(updater.forceDevUpdateConfig).toBe(false);
    expect(updater.logger).toBe(logger);
  });

  it('beta channel allows prereleases; the dev override forces the dev config', () => {
    const updater = freshUpdater();
    configureAutoUpdater(updater, { channel: 'beta', devUpdateForced: true, logger: silentLogger() });
    expect(updater.allowPrerelease).toBe(true);
    expect(updater.forceDevUpdateConfig).toBe(true);
    expect(updater.disableWebInstaller).toBe(true);
  });
});

describe('electron-updater NSIS download with our config (N1)', () => {
  it("library default (false) is the warning's cause on a full-installer download", async () => {
    const { result, warn, download } = await runNsisDownloadTask(freshUpdater().disableWebInstaller);
    await result;
    expect(webInstallerWarnings(warn)).toHaveLength(1);
    expect(download).toHaveBeenCalledTimes(1);
  });

  it('configured updater downloads the full installer with no warning', async () => {
    const updater = freshUpdater();
    configureAutoUpdater(updater, { channel: 'stable', devUpdateForced: false, logger: silentLogger() });
    const { result, warn, download } = await runNsisDownloadTask(updater.disableWebInstaller);
    await result;
    expect(webInstallerWarnings(warn)).toHaveLength(0);
    expect(warn).not.toHaveBeenCalled();
    expect(download).toHaveBeenCalledTimes(1);
  });

  it('configured updater refuses a web-installer package instead of downloading it', async () => {
    const updater = freshUpdater();
    configureAutoUpdater(updater, { channel: 'stable', devUpdateForced: false, logger: silentLogger() });
    const { result, download } = await runNsisDownloadTask(updater.disableWebInstaller, true);
    await expect(result).rejects.toMatchObject({ code: 'ERR_UPDATER_WEB_INSTALLER_DISABLED' });
    expect(download).not.toHaveBeenCalled();
  });
});
