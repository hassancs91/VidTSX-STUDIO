/**
 * The one place electron-updater's switches are set (pure, so it is testable
 * without Electron). updater-service.ts calls it once, after the dev/macOS gates.
 */

import type { AppUpdater, Logger } from 'electron-updater';
import type { UpdateChannel } from '../../../shared/ipc/types';

export type ConfigurableUpdater = Pick<
  AppUpdater,
  | 'logger'
  | 'autoDownload'
  | 'autoInstallOnAppQuit'
  | 'allowPrerelease'
  | 'disableWebInstaller'
  | 'forceDevUpdateConfig'
>;

export interface UpdaterConfigOptions {
  channel: UpdateChannel;
  devUpdateForced: boolean;
  logger: Logger;
}

export function configureAutoUpdater(updater: ConfigurableUpdater, options: UpdaterConfigOptions): void {
  updater.logger = options.logger;
  updater.autoDownload = false; // driven by our own setting instead
  updater.autoInstallOnAppQuit = true;
  updater.allowPrerelease = options.channel === 'beta';
  // We publish the full NSIS installer only (electron-builder.yml win.target =
  // nsis, never nsis-web). electron-updater 6.x defaults this to false and then
  // warns "disableWebInstaller is set to false…" on every download (N1); true
  // also refuses a web-installer package, whose payload may skip the signature check.
  updater.disableWebInstaller = true;
  if (options.devUpdateForced) updater.forceDevUpdateConfig = true;
}
