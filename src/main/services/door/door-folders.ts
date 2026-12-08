// The folders an outside job may write to (T29): its own folder,
// <output folder>/outside (Videos\VidTSX\outside by default), and the allowed
// folders of own-command jobs (PLAN step 6; the list starts empty, so until
// the user adds one only the outside folder is allowed).

import path from 'path';
import { getOutputFolder } from '../settings';
import { getValue } from '../settings-db';

/** Settings key the step 6 allowed-folder list will be saved under. */
export const ALLOWED_FOLDERS_KEY = 'ownCommandFolders';

export async function doorFolders(): Promise<{ outside: string; allowed: string[] }> {
  const stored = getValue<unknown>(ALLOWED_FOLDERS_KEY);
  const allowed = Array.isArray(stored) ? stored.filter((p): p is string => typeof p === 'string' && path.isAbsolute(p)) : [];
  return { outside: path.join(await getOutputFolder(), 'outside'), allowed };
}
