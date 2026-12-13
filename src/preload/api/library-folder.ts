import { ipcRenderer, type IpcRendererEvent } from 'electron';
import { IPC } from '../../shared/ipc/channels';
import type {
  LibraryFolderCheckResponse,
  LibraryFolderPathRequest,
  LibraryFolderPickResponse,
  LibraryFolderRestartRequest,
  LibraryFolderRestartResponse,
  LibraryFolderSimpleResponse,
  LibraryFolderStateResponse,
  LibraryFolderSwitchRequest,
} from '../../shared/ipc/types';
import type { LibraryFolderState } from '../../shared/types/library-folder';

/** Settings > Library folder (docs/studio/LIBRARY_FOLDER_DESIGN.md). */
export const libraryFolderApi = {
  libraryFolderState: (): Promise<LibraryFolderStateResponse> => ipcRenderer.invoke(IPC.LIBRARY_FOLDER_STATE),
  libraryFolderCheck: (data: LibraryFolderPathRequest): Promise<LibraryFolderCheckResponse> =>
    ipcRenderer.invoke(IPC.LIBRARY_FOLDER_CHECK, data),
  libraryFolderCreate: (data: LibraryFolderPathRequest): Promise<LibraryFolderCheckResponse> =>
    ipcRenderer.invoke(IPC.LIBRARY_FOLDER_CREATE, data),
  libraryFolderPick: (): Promise<LibraryFolderPickResponse> => ipcRenderer.invoke(IPC.LIBRARY_FOLDER_PICK),
  libraryFolderSwitch: (data: LibraryFolderSwitchRequest): Promise<LibraryFolderStateResponse> =>
    ipcRenderer.invoke(IPC.LIBRARY_FOLDER_SWITCH, data),
  libraryFolderStop: (): Promise<LibraryFolderStateResponse> => ipcRenderer.invoke(IPC.LIBRARY_FOLDER_STOP),
  libraryFolderContinue: (): Promise<LibraryFolderStateResponse> => ipcRenderer.invoke(IPC.LIBRARY_FOLDER_CONTINUE),
  libraryFolderCancel: (): Promise<LibraryFolderStateResponse> => ipcRenderer.invoke(IPC.LIBRARY_FOLDER_CANCEL),
  libraryFolderOutcomeSeen: (): Promise<LibraryFolderStateResponse> =>
    ipcRenderer.invoke(IPC.LIBRARY_FOLDER_OUTCOME_SEEN),
  libraryFolderRestart: (data?: LibraryFolderRestartRequest): Promise<LibraryFolderRestartResponse> =>
    ipcRenderer.invoke(IPC.LIBRARY_FOLDER_RESTART, data),
  libraryFolderOpen: (): Promise<LibraryFolderSimpleResponse> => ipcRenderer.invoke(IPC.LIBRARY_FOLDER_OPEN),
  onLibraryFolderEvent: (callback: (state: LibraryFolderState) => void): (() => void) => {
    const handler = (_event: IpcRendererEvent, state: LibraryFolderState): void => callback(state);
    ipcRenderer.on(IPC.LIBRARY_FOLDER_EVENT, handler);
    return () => {
      ipcRenderer.removeListener(IPC.LIBRARY_FOLDER_EVENT, handler);
    };
  },
};
