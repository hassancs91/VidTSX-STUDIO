import { app, shell } from 'electron';
import type { AppGetInfoResponse, AppGetIsDevResponse, AppOpenExternalRequest, AppOpenExternalResponse, AppPendingPackageKindResponse } from '../../shared/ipc/types';
import { pendingPackageKind } from '../services/packages/pending-open';

export async function handleAppGetInfo(): Promise<AppGetInfoResponse> {
  return {
    version: app.getVersion(),
    name: app.getName(),
  };
}

export async function handleAppGetIsDev(): Promise<AppGetIsDevResponse> {
  return { isDev: !app.isPackaged };
}

export async function handleAppPendingPackageKind(): Promise<AppPendingPackageKindResponse> {
  try {
    return { kind: pendingPackageKind() };
  } catch {
    return { kind: null };
  }
}

export async function handleAppOpenExternal(
  _event: Electron.IpcMainInvokeEvent,
  data: AppOpenExternalRequest
): Promise<AppOpenExternalResponse> {
  try {
    await shell.openExternal(data.url);
    return { success: true };
  } catch (error) {
    return {
      success: false,
      error: error instanceof Error ? error.message : 'Failed to open URL'
    };
  }
}

export const appHandlers = {
  handleAppGetInfo,
  handleAppOpenExternal,
};
