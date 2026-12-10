import type { IpcMainInvokeEvent } from 'electron';
import { shell } from 'electron';
import fs from 'fs/promises';
import { getActiveJobs } from '../services/remotion-renderer';
import { listHistoryEntries } from '../services/render-queue-db';
import { getOutputFolder } from '../services/settings';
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
      return { success: false, error: 'Missing filePath' };
    }

    const result = await shell.openPath(data.filePath);
    if (result) {
      // openPath returns an error string if failed, empty string on success
      return { success: false, error: result };
    }

    return { success: true };
  } catch (err) {
    const error = err instanceof Error ? err.message : 'Failed to open file';
    return { success: false, error };
  }
}

export async function handleRenderOpenFolder(
  _event: IpcMainInvokeEvent,
  data: RenderOpenFolderRequest
): Promise<RenderOpenFolderResponse> {
  try {
    if (!data.filePath) {
      return { success: false, error: 'Missing filePath' };
    }

    shell.showItemInFolder(data.filePath);
    return { success: true };
  } catch (err) {
    const error = err instanceof Error ? err.message : 'Failed to open folder';
    return { success: false, error };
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
    const error = err instanceof Error ? err.message : 'Failed to load render history';
    return { entries: [], error };
  }
}
