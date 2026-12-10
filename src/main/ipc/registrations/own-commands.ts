import { ipcMain } from 'electron';
import { IPC } from '@shared/ipc/channels';
import { seedApprovalsForTests } from '../../services/own-command/test-seed';
import { handleOwnCommandsApprove, handleOwnCommandsAsks, handleOwnCommandsDeny, handleOwnCommandsRemoveApproval } from '../own-command-approval-handlers';
import { handleOwnCommandsGet, handleOwnCommandsPickFolder, handleOwnCommandsSet, handleRenderQueueOpenLog } from '../own-command-handlers';

/** Own-command jobs (T36/T37): Settings, a Queue row's log, and approvals. */
export function registerOwnCommandsIpc(): void {
  seedApprovalsForTests();
  ipcMain.handle(IPC.OWN_COMMANDS_GET, handleOwnCommandsGet);
  ipcMain.handle(IPC.OWN_COMMANDS_SET, handleOwnCommandsSet);
  ipcMain.handle(IPC.OWN_COMMANDS_PICK_FOLDER, handleOwnCommandsPickFolder);
  ipcMain.handle(IPC.RENDER_QUEUE_OPEN_LOG, handleRenderQueueOpenLog);
  // A command's one approval (T37): only here, never through the door.
  ipcMain.handle(IPC.OWN_COMMANDS_ASKS, handleOwnCommandsAsks);
  ipcMain.handle(IPC.OWN_COMMANDS_APPROVE, handleOwnCommandsApprove);
  ipcMain.handle(IPC.OWN_COMMANDS_DENY, handleOwnCommandsDeny);
  ipcMain.handle(IPC.OWN_COMMANDS_REMOVE_APPROVAL, handleOwnCommandsRemoveApproval);
}
