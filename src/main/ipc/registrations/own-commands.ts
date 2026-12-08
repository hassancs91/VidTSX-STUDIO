import { ipcMain } from 'electron';
import { IPC } from '@shared/ipc/channels';
import { seedApprovalsForTests } from '../../services/own-command/test-seed';
import { handleOwnCommandsGet, handleOwnCommandsPickFolder, handleOwnCommandsSet, handleRenderQueueOpenLog } from '../own-command-handlers';

/** Own-command jobs (T36): Settings and a Queue row's log. */
export function registerOwnCommandsIpc(): void {
  seedApprovalsForTests();
  ipcMain.handle(IPC.OWN_COMMANDS_GET, handleOwnCommandsGet);
  ipcMain.handle(IPC.OWN_COMMANDS_SET, handleOwnCommandsSet);
  ipcMain.handle(IPC.OWN_COMMANDS_PICK_FOLDER, handleOwnCommandsPickFolder);
  ipcMain.handle(IPC.RENDER_QUEUE_OPEN_LOG, handleRenderQueueOpenLog);
}
