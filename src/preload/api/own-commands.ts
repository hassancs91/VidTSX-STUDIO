import { ipcRenderer } from 'electron';
import { IPC } from '../../shared/ipc/channels';
import type { OwnCommandApprovalRemoveRequest, OwnCommandAsksResponse, OwnCommandOpenAskEvent, OwnCommandsPickResponse, OwnCommandsResponse, OwnCommandsSetRequest, RenderQueueActionResponse, RenderQueueJobRequest } from '../../shared/ipc/types';

/** Own-command jobs (T36): Settings > Outside access, and a Queue row's log. */
export const ownCommandsApi = {
  ownCommandsGet: (): Promise<OwnCommandsResponse> => ipcRenderer.invoke(IPC.OWN_COMMANDS_GET),
  ownCommandsSet: (data: OwnCommandsSetRequest): Promise<OwnCommandsResponse> => ipcRenderer.invoke(IPC.OWN_COMMANDS_SET, data),
  ownCommandsPickFolder: (): Promise<OwnCommandsPickResponse> => ipcRenderer.invoke(IPC.OWN_COMMANDS_PICK_FOLDER),
  renderQueueOpenLog: (data: RenderQueueJobRequest): Promise<RenderQueueActionResponse> => ipcRenderer.invoke(IPC.RENDER_QUEUE_OPEN_LOG, data),
  // A command's one approval (T37).
  ownCommandsAsks: (): Promise<OwnCommandAsksResponse> => ipcRenderer.invoke(IPC.OWN_COMMANDS_ASKS),
  ownCommandsApprove: (data: RenderQueueJobRequest): Promise<RenderQueueActionResponse> => ipcRenderer.invoke(IPC.OWN_COMMANDS_APPROVE, data),
  ownCommandsDeny: (data: RenderQueueJobRequest): Promise<RenderQueueActionResponse> => ipcRenderer.invoke(IPC.OWN_COMMANDS_DENY, data),
  ownCommandsRemoveApproval: (data: OwnCommandApprovalRemoveRequest): Promise<OwnCommandsResponse> => ipcRenderer.invoke(IPC.OWN_COMMANDS_REMOVE_APPROVAL, data),
  onOwnCommandsOpenAsk: (callback: (event: OwnCommandOpenAskEvent) => void): (() => void) => {
    const handler = (_e: unknown, event: OwnCommandOpenAskEvent) => callback(event);
    ipcRenderer.on(IPC.OWN_COMMANDS_OPEN_ASK, handler);
    return () => {
      ipcRenderer.removeListener(IPC.OWN_COMMANDS_OPEN_ASK, handler);
    };
  },
};
