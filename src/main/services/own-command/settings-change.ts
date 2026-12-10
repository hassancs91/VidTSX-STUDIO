// Checks a change to the own-command settings from the Settings screen (T36)
// before anything is saved: `enabled` must be a boolean; `folders` a list of
// at most 50 full local paths of existing folders, with no `..` step. A bad
// value refuses the whole change with a plain message.

import path from 'path';
import type { OwnCommandsSetRequest, OwnCommandsState } from '../../../shared/ipc/types';
import { isLocalDrivePath } from '../door/local-path';
import { climbs, realFolderFs, type FolderFs } from './folder-match';

export const MAX_FOLDERS = 50;

export type ChangeCheck = { ok: true; change: Partial<OwnCommandsState> } | { ok: false; error: string };

export async function checkSettingsChange(input: unknown, fsx: FolderFs = realFolderFs): Promise<ChangeCheck> {
  if (typeof input !== 'object' || input === null || Array.isArray(input)) return { ok: false, error: 'The change was not understood.' };
  const r = input as OwnCommandsSetRequest & Record<string, unknown>;
  const extra = Object.keys(r).find((k) => k !== 'enabled' && k !== 'folders');
  if (extra) return { ok: false, error: 'The change was not understood.' };
  const change: Partial<OwnCommandsState> = {};
  if (r.enabled !== undefined) {
    if (typeof r.enabled !== 'boolean') return { ok: false, error: 'The change was not understood.' };
    change.enabled = r.enabled;
  }
  if (r.folders !== undefined) {
    if (!Array.isArray(r.folders) || r.folders.length > MAX_FOLDERS) return { ok: false, error: `The list can hold at most ${MAX_FOLDERS} folders.` };
    const kept: string[] = [];
    for (const f of r.folders) {
      if (typeof f !== 'string' || f.length > 1024 || !isLocalDrivePath(f) || climbs(f)) {
        return { ok: false, error: 'Each folder must be a full path on a drive of this computer.' };
      }
      try {
        if (!(await fsx.isDirectory(f))) return { ok: false, error: `"${f}" is not a folder.` };
      } catch {
        return { ok: false, error: `There is no folder at "${f}".` };
      }
      const norm = path.resolve(f);
      if (!kept.some((k) => k.toLowerCase() === norm.toLowerCase())) kept.push(norm);
    }
    change.folders = kept;
  }
  return { ok: true, change };
}
