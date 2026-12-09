import { ipcRenderer } from 'electron';
import { IPC } from '../../shared/ipc/channels';
import type { BackgroundSettingsResponse, BackgroundSettingsSetRequest, BackgroundWindowCloseResponse } from '../../shared/ipc/types';

/** Settings > Background (T24). */
export const backgroundApi = {
  backgroundSettingsGet: (): Promise<BackgroundSettingsResponse> => ipcRenderer.invoke(IPC.BACKGROUND_SETTINGS_GET),
  backgroundSettingsSet: (data: BackgroundSettingsSetRequest): Promise<BackgroundSettingsResponse> =>
    ipcRenderer.invoke(IPC.BACKGROUND_SETTINGS_SET, data),
  /** The page's window.close() (T143): closed by main like the window's X. */
  backgroundWindowClose: (): Promise<BackgroundWindowCloseResponse> => ipcRenderer.invoke(IPC.BACKGROUND_WINDOW_CLOSE),
};
