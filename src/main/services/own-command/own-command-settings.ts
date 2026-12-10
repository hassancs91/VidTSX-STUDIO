// Own-command settings (T36), in the settings database: the on/off switch
// (off when missing: nothing runs), the allowed folders (empty when missing)
// and the approved commands. A stored value of the wrong shape reads as the
// safe default.

import { getValue, setValue } from '../settings-db';
import { ALLOWED_FOLDERS_KEY } from '../door/door-folders';
import type { CommandIdentity } from './command-identity';

export const ENABLED_KEY = 'ownCommandsEnabled';
export const APPROVALS_KEY = 'ownCommandApprovals';

export interface ApprovedCommand extends CommandIdentity {
  id: string;
  approvedAt: number;
}

export interface OwnCommandSettingsStore {
  enabled(): boolean;
  folders(): string[];
  approvals(): ApprovedCommand[];
  saveApprovals(list: ApprovedCommand[]): void;
  setEnabled(on: boolean): void;
  saveFolders(list: string[]): void;
}

const isStrings = (v: unknown): v is string[] => Array.isArray(v) && v.every((s) => typeof s === 'string');

export function parseApprovals(raw: unknown): ApprovedCommand[] {
  if (!Array.isArray(raw)) return [];
  return raw.filter((v): v is ApprovedCommand => {
    if (typeof v !== 'object' || v === null) return false;
    const r = v as Record<string, unknown>;
    return (
      typeof r.id === 'string' && typeof r.folder === 'string' && typeof r.program === 'string' &&
      typeof r.approvedAt === 'number' && isStrings(r.args) &&
      (r.lead === null || isStrings(r.lead)) && (r.script === null || typeof r.script === 'string') &&
      (r.lead === null) === (r.script === null)
    );
  });
}

export const ownCommandSettings: OwnCommandSettingsStore = {
  enabled: () => getValue<unknown>(ENABLED_KEY) === true,
  folders: () => {
    const v = getValue<unknown>(ALLOWED_FOLDERS_KEY);
    return isStrings(v) ? v : [];
  },
  approvals: () => parseApprovals(getValue<unknown>(APPROVALS_KEY)),
  saveApprovals: (list) => setValue(APPROVALS_KEY, list),
  setEnabled: (on) => setValue(ENABLED_KEY, on === true),
  saveFolders: (list) => setValue(ALLOWED_FOLDERS_KEY, list),
};
