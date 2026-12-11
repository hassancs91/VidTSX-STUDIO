import type { IpcMainInvokeEvent } from 'electron';
import type { StudioProjectDiskCheckRequest, StudioProjectDiskCheckResponse } from '../../shared/ipc/types';
import { logEngine } from '../../logging/log-engine';
import { projectWriter } from '../services/studio/project-writer';
import { isValidProjectId } from '../services/studio/studio-paths';

const log = logEngine.createLogger('StudioProjectDisk');

/** The open editor asks: was project.json changed by something other than
 *  this app since I loaded or saved it? (An outside editor writes the project
 *  while it is open; the editor then loads the file again.) */
export async function handleStudioProjectDiskCheck(
  _event: IpcMainInvokeEvent,
  data: StudioProjectDiskCheckRequest,
): Promise<StudioProjectDiskCheckResponse> {
  try {
    const id = data?.id;
    if (typeof id !== 'string' || !isValidProjectId(id)) {
      return { success: false, error: 'A valid project id is required.' };
    }
    return { success: true, changed: await projectWriter.changedOnDisk(id) };
  } catch (err) {
    log.error('Could not check project.json for outside changes', err);
    return { success: false, error: 'The project file could not be checked.' };
  }
}
