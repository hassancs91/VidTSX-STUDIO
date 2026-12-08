import { ipcRenderer } from 'electron';
import { IPC } from '../../shared/ipc/channels';
import type { OwnCommandsPickResponse, OwnCommandsResponse, OwnCommandsSetRequest, RenderQueueActionResponse, RenderQueueJobRequest } from '../../shared/ipc/types';

/** Own-command jobs (T36): Settings > Outside access, and a Queue row's log. */
export const ownCommandsApi = {
  ownCommandsGet: (): Promise<OwnCommandsResponse> => ipcRenderer.invoke(IPC.OWN_COMMANDS_GET),
  ownCommandsSet: (data: OwnCommandsSetRequest): Promise<OwnCommandsResponse> => ipcRenderer.invoke(IPC.OWN_COMMANDS_SET, data),
  ownCommandsPickFolder: (): Promise<OwnCommandsPickResponse> => ipcRenderer.invoke(IPC.OWN_COMMANDS_PICK_FOLDER),
  renderQueueOpenLog: (data: RenderQueueJobRequest): Promise<RenderQueueActionResponse> => ipcRenderer.invoke(IPC.RENDER_QUEUE_OPEN_LOG, data),
};
