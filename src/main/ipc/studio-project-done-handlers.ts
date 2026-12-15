import type { IpcMainInvokeEvent } from 'electron';
import type { StudioProjectDoneSetRequest, StudioProjectDoneSetResponse } from '../../shared/ipc/types';
import { logEngine } from '../../logging/log-engine';
import { projectWriter } from '../services/studio/project-writer';
import { isValidProjectId } from '../services/studio/studio-paths';

const log = logEngine.createLogger('StudioProjectDone');

const refuse = (error: string): StudioProjectDoneSetResponse => ({
  success: false,
  reason: 'bad-input',
  error,
});

/** Mark or unmark a closed project as done from its card. Only `doneAt` changes. */
export async function handleStudioProjectDoneSet(
  _event: IpcMainInvokeEvent,
  data: StudioProjectDoneSetRequest,
): Promise<StudioProjectDoneSetResponse> {
  const id: unknown = data?.id;
  const done: unknown = data?.done;
  if (typeof id !== 'string' || !isValidProjectId(id)) {
    return refuse('That project could not be found.');
  }
  if (typeof done !== 'boolean') {
    return refuse('Done must be true or false.');
  }
  try {
    const doneAt = await projectWriter.setDone(id, done);
    return { success: true, ...(doneAt ? { doneAt } : {}) };
  } catch (err) {
    log.error('Could not update the done state of a project', err, { id });
    if ((err as NodeJS.ErrnoException)?.code === 'ENOENT') {
      return { success: false, reason: 'not-found', error: 'That project could not be found.' };
    }
    return { success: false, reason: 'failed', error: 'Could not update this project. Try again.' };
  }
}
