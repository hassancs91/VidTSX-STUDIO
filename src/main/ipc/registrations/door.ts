import { ipcMain } from 'electron';
import { IPC } from '@shared/ipc/channels';
import { handleDoorSetupCopy, handleDoorSet, handleDoorStateGet, handleDoorTokenRegenerate, handleDoorTokenShow } from '../door-handlers';

export function registerDoorIpc(): void {
  ipcMain.handle(IPC.DOOR_STATE_GET, handleDoorStateGet);
  ipcMain.handle(IPC.DOOR_SET, handleDoorSet);
  ipcMain.handle(IPC.DOOR_TOKEN_SHOW, handleDoorTokenShow);
  ipcMain.handle(IPC.DOOR_TOKEN_REGENERATE, handleDoorTokenRegenerate);
  ipcMain.handle(IPC.DOOR_SETUP_COPY, handleDoorSetupCopy);
}
