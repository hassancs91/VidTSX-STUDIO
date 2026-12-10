/**
 * Every "Restart & install" button (toast, status-bar chip, Home chip,
 * Settings → Updates) asks through here instead of installing straight away.
 * One `UpdateInstallConfirm` mounted at the app root answers: it says the app
 * will close for a few minutes and reopen by itself, then installs.
 *
 * Why: the installer runs silently, so a user saw nothing for about four
 * minutes and could think the app had crashed (U3-SILENT, 1.5.1 test run).
 */
export const UPDATE_INSTALL_REQUEST_EVENT = 'vidtsx:update-install-request';

export interface UpdateInstallRequestDetail {
  version: string | null;
}

export function requestUpdateInstall(version: string | null): void {
  window.dispatchEvent(
    new CustomEvent<UpdateInstallRequestDetail>(UPDATE_INSTALL_REQUEST_EVENT, { detail: { version } }),
  );
}
