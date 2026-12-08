import { ipcRenderer } from 'electron';
import { IPC } from '../../shared/ipc/channels';
import type { DoorSetupCopyResponse, DoorSetRequest, DoorStateResponse, DoorTokenResponse } from '../../shared/ipc/types';

/** Settings > Outside access (T28). */
export const doorApi = {
  doorStateGet: (): Promise<DoorStateResponse> => ipcRenderer.invoke(IPC.DOOR_STATE_GET),
  doorSet: (data: DoorSetRequest): Promise<DoorStateResponse> => ipcRenderer.invoke(IPC.DOOR_SET, data),
  doorTokenShow: (): Promise<DoorTokenResponse> => ipcRenderer.invoke(IPC.DOOR_TOKEN_SHOW),
  doorTokenRegenerate: (): Promise<DoorTokenResponse> => ipcRenderer.invoke(IPC.DOOR_TOKEN_REGENERATE),
  doorSetupCopy: (): Promise<DoorSetupCopyResponse> => ipcRenderer.invoke(IPC.DOOR_SETUP_COPY),
};
