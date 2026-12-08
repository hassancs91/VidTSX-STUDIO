import { ipcRenderer } from 'electron';
import { IPC } from '../../shared/ipc/channels';
import type { BackgroundSettingsResponse, BackgroundSettingsSetRequest } from '../../shared/ipc/types';

/** Settings > Background (T24). */
export const backgroundApi = {
  backgroundSettingsGet: (): Promise<BackgroundSettingsResponse> => ipcRenderer.invoke(IPC.BACKGROUND_SETTINGS_GET),
  backgroundSettingsSet: (data: BackgroundSettingsSetRequest): Promise<BackgroundSettingsResponse> =>
    ipcRenderer.invoke(IPC.BACKGROUND_SETTINGS_SET, data),
};
