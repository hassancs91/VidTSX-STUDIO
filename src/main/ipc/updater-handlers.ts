import type {
  UpdaterCancelResponse,
  UpdaterCheckRequest,
  UpdaterCheckResponse,
  UpdaterDownloadResponse,
  UpdaterGetStateResponse,
  UpdaterInstallResponse,
  UpdaterSetPrefsRequest,
  UpdaterSetPrefsResponse,
} from '../../shared/ipc/types';
import {
  cancelDownload,
  checkForUpdates,
  downloadUpdate,
  getUpdaterState,
  installUpdate,
  setPrefs,
} from '../services/updater/updater-service';
import { checkInstallRequest } from '../services/updater/install-request';
import { toUserMessage as toUpdateUserMessage } from '../services/updater/update-error-text';
import { logEngine } from '../../logging/log-engine';

export async function handleUpdaterGetState(): Promise<UpdaterGetStateResponse> {
  return { state: getUpdaterState() };
}

export async function handleUpdaterCheck(
  _event: Electron.IpcMainInvokeEvent,
  data?: UpdaterCheckRequest
): Promise<UpdaterCheckResponse> {
  try {
    const state = await checkForUpdates(data?.trigger ?? 'manual');
    return { success: true, state };
  } catch (error) {
    logEngine.error('Updater', 'Update check failed', error);
    return {
      success: false,
      state: getUpdaterState(),
      error: toUpdateUserMessage(error),
    };
  }
}

export async function handleUpdaterDownload(): Promise<UpdaterDownloadResponse> {
  try {
    return await downloadUpdate();
  } catch (error) {
    logEngine.error('Updater', 'Update download failed', error);
    return {
      success: false,
      error: toUpdateUserMessage(error),
    };
  }
}

export async function handleUpdaterCancel(): Promise<UpdaterCancelResponse> {
  try {
    return { success: cancelDownload() };
  } catch {
    return { success: false };
  }
}

export async function handleUpdaterInstall(
  _event: Electron.IpcMainInvokeEvent,
  data?: unknown
): Promise<UpdaterInstallResponse> {
  try {
    const request = checkInstallRequest(data);
    if (!request.ok) {
      logEngine.warn('Updater', `Install request refused: ${request.error}`);
      return { success: false, error: request.error };
    }
    return await installUpdate({ force: request.force });
  } catch (error) {
    logEngine.error('Updater', 'Install request failed', error);
    return { success: false, error: "The update couldn't start. Try again from Settings → Updates." };
  }
}

export async function handleUpdaterSetPrefs(
  _event: Electron.IpcMainInvokeEvent,
  data: UpdaterSetPrefsRequest
): Promise<UpdaterSetPrefsResponse> {
  try {
    const state = await setPrefs(data ?? {});
    return { success: true, state };
  } catch {
    return { success: false, state: getUpdaterState() };
  }
}
