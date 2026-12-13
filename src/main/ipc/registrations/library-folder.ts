import { ipcMain, webContents } from 'electron';
import { IPC } from '@shared/ipc/channels';
import {
  handleLibraryFolderCancel,
  handleLibraryFolderCheck,
  handleLibraryFolderContinue,
  handleLibraryFolderCreate,
  handleLibraryFolderOpen,
  handleLibraryFolderOutcomeSeen,
  handleLibraryFolderPick,
  handleLibraryFolderRestart,
  handleLibraryFolderState,
  handleLibraryFolderStop,
  handleLibraryFolderSwitch,
} from '../library-folder-handlers';
import { librarySwitch } from '../../services/library/library-folder-app';

export function registerLibraryFolderIpc(): void {
  ipcMain.handle(IPC.LIBRARY_FOLDER_STATE, handleLibraryFolderState);
  ipcMain.handle(IPC.LIBRARY_FOLDER_CHECK, handleLibraryFolderCheck);
  ipcMain.handle(IPC.LIBRARY_FOLDER_CREATE, handleLibraryFolderCreate);
  ipcMain.handle(IPC.LIBRARY_FOLDER_PICK, handleLibraryFolderPick);
  ipcMain.handle(IPC.LIBRARY_FOLDER_SWITCH, handleLibraryFolderSwitch);
  ipcMain.handle(IPC.LIBRARY_FOLDER_STOP, handleLibraryFolderStop);
  ipcMain.handle(IPC.LIBRARY_FOLDER_CONTINUE, handleLibraryFolderContinue);
  ipcMain.handle(IPC.LIBRARY_FOLDER_CANCEL, handleLibraryFolderCancel);
  ipcMain.handle(IPC.LIBRARY_FOLDER_OUTCOME_SEEN, handleLibraryFolderOutcomeSeen);
  ipcMain.handle(IPC.LIBRARY_FOLDER_RESTART, handleLibraryFolderRestart);
  ipcMain.handle(IPC.LIBRARY_FOLDER_OPEN, handleLibraryFolderOpen);
  librarySwitch.onState((state) => {
    for (const contents of webContents.getAllWebContents()) {
      if (!contents.isDestroyed()) contents.send(IPC.LIBRARY_FOLDER_EVENT, state);
    }
  });
}
