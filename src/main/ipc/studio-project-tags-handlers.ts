import type { IpcMainInvokeEvent } from 'electron';
import type { StudioProjectTagsSetRequest, StudioProjectTagsSetResponse } from '../../shared/ipc/types';
import { PROJECT_TAGS_MAX, PROJECT_TAG_MAX_CHARS } from '../../shared/studio/project-tags';
import { logEngine } from '../../logging/log-engine';
import { projectWriter } from '../services/studio/project-writer';
import { isValidProjectId } from '../services/studio/studio-paths';

const log = logEngine.createLogger('StudioProjectTags');

const refuse = (error: string): StudioProjectTagsSetResponse => ({ success: false, reason: 'bad-input', error });

/** Set the tags of a project from its card. Only project.json's tags change. */
export async function handleStudioProjectTagsSet(
  _event: IpcMainInvokeEvent,
  data: StudioProjectTagsSetRequest,
): Promise<StudioProjectTagsSetResponse> {
  const id: unknown = data?.id;
  const tags: unknown = data?.tags;
  if (typeof id !== 'string' || !isValidProjectId(id)) return refuse('That project could not be found.');
  if (!Array.isArray(tags) || tags.some((tag) => typeof tag !== 'string')) return refuse('Tags must be text.');
  if (tags.length > PROJECT_TAGS_MAX) return refuse(`A project can have up to ${PROJECT_TAGS_MAX} tags.`);
  if (tags.some((tag: string) => [...tag].length > PROJECT_TAG_MAX_CHARS)) {
    return refuse(`A tag can have up to ${PROJECT_TAG_MAX_CHARS} characters.`);
  }
  try {
    return { success: true, tags: await projectWriter.setTags(id, tags) };
  } catch (err) {
    log.error('Could not save the tags of a project', err, { id });
    if ((err as NodeJS.ErrnoException)?.code === 'ENOENT') {
      return { success: false, reason: 'not-found', error: 'That project could not be found.' };
    }
    return { success: false, reason: 'failed', error: 'The tags could not be saved. Try again.' };
  }
}
