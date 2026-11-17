import { ipcMain } from 'electron';
import { IPC } from '@shared/ipc/channels';
import { handleLicenceAcksAdd, handleLicenceAcksGet } from '../licence-acks-handlers';

export function registerLicenceAcksIpc(): void {
  ipcMain.handle(IPC.LICENCE_ACKS_GET, handleLicenceAcksGet);
  ipcMain.handle(IPC.LICENCE_ACKS_ADD, handleLicenceAcksAdd);
}
