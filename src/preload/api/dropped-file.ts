import { webUtils } from 'electron';

// A dropped file's place on disk (B-inv-8). `File.path` is gone since
// Electron 32; `webUtils.getPathForFile` is its supported replacement, and it
// only works here, in the preload, on the File object the page hands over.
// No IPC channel: nothing leaves the renderer process.
export const droppedFileApi = {
  /** The absolute path of a file dropped on the page; '' when it has none (a File made in script). */
  pathForDroppedFile: (file: File): string => {
    try {
      const filePath: unknown = webUtils.getPathForFile(file);
      return typeof filePath === 'string' ? filePath : '';
    } catch {
      return '';
    }
  },
};
