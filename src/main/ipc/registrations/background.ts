import { ipcMain } from 'electron';
import { IPC } from '@shared/ipc/channels';
import { handleBackgroundSettingsGet, handleBackgroundSettingsSet } from '../background-handlers';

export function registerBackgroundIpc(): void {
  ipcMain.handle(IPC.BACKGROUND_SETTINGS_GET, handleBackgroundSettingsGet);
  ipcMain.handle(IPC.BACKGROUND_SETTINGS_SET, handleBackgroundSettingsSet);
}
