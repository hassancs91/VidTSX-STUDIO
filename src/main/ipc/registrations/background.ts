import { ipcMain } from 'electron';
import { IPC } from '@shared/ipc/channels';
import { handleBackgroundSettingsGet, handleBackgroundSettingsSet, handleBackgroundWindowClose } from '../background-handlers';

export function registerBackgroundIpc(): void {
  ipcMain.handle(IPC.BACKGROUND_SETTINGS_GET, handleBackgroundSettingsGet);
  ipcMain.handle(IPC.BACKGROUND_SETTINGS_SET, handleBackgroundSettingsSet);
  ipcMain.handle(IPC.BACKGROUND_WINDOW_CLOSE, handleBackgroundWindowClose);
}
