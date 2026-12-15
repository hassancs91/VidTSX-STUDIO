import type { IpcMainInvokeEvent } from 'electron';
import { shell } from 'electron';
import fs from 'fs/promises';
import { getActiveJobs } from '../services/remotion-renderer';
import { listHistoryEntries } from '../services/render-queue-db';
import { getOutputFolder } from '../services/settings';
import { logEngine } from '../../logging/log-engine';
import { failWith } from '../../shared/errors';

const log = logEngine.createLogger('RenderIpc');
import type {
  RenderQueueGetRequest,
  RenderQueueGetResponse,
  RenderOpenFileRequest,
  RenderOpenFileResponse,
  RenderOpenFolderRequest,
  RenderOpenFolderResponse,
  RenderGetVideosDirResponse,
  RenderHistoryLoadResponse,
} from '../../shared/ipc/types';

// The queue itself (submit, cancel, retry, clear) lives in
// render-queue-handlers.ts; these are the file and history helpers around it.

export async function handleRenderQueueGet(
  _event: IpcMainInvokeEvent,
  _data: RenderQueueGetRequest
): Promise<RenderQueueGetResponse> {
  try {
    const jobs = getActiveJobs();
    return { jobs };
  } catch (err) {
    return { jobs: [] };
  }
}

export async function handleRenderOpenFile(
  _event: IpcMainInvokeEvent,
  data: RenderOpenFileRequest
): Promise<RenderOpenFileResponse> {
  try {
    if (!data.filePath) {
      return { success: false, error: 'The file path is missing.' };
    }

    const result = await shell.openPath(data.filePath);
    if (result) {
      log.warn('Could not open rendered file', { filePath: data.filePath, error: result });
      return { success: false, error: 'Could not open the file. It may have been moved or deleted.' };
    }

    return { success: true };
  } catch (err) {
    return { success: false, error: failWith(log, err, 'Could not open the file.') };
  }
}

export async function handleRenderOpenFolder(
  _event: IpcMainInvokeEvent,
  data: RenderOpenFolderRequest
): Promise<RenderOpenFolderResponse> {
  try {
    if (!data.filePath) {
      return { success: false, error: 'The file path is missing.' };
    }

    shell.showItemInFolder(data.filePath);
    return { success: true };
  } catch (err) {
    return { success: false, error: failWith(log, err, 'Could not open the folder.') };
  }
}

export async function handleRenderGetVideosDir(
  _event: IpcMainInvokeEvent
): Promise<RenderGetVideosDirResponse> {
  const videosDir = await getOutputFolder();
  return { path: videosDir };
}

export async function handleRenderHistoryLoad(
  _event: IpcMainInvokeEvent
): Promise<RenderHistoryLoadResponse> {
  try {
    const entries = listHistoryEntries();
    const verified = await Promise.all(
      entries.map(async (entry) => {
        let exists = false;
        if (entry.outputPath) {
          try {
            const stat = await fs.stat(entry.outputPath);
            exists = stat.isFile();
          } catch {
            exists = false;
          }
        }
        return { ...entry, exists };
      })
    );
    return { entries: verified };
  } catch (err) {
    return { entries: [], error: failWith(log, err, 'Could not load render history.') };
  }
}
