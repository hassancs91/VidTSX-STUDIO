// The one gate every own-command job passes, at submit and again just before
// it runs (T36): the feature is on, the folder is allowed, the program is a
// real program file (no shell), it loads no code from outside the folder
// (T129), and the command is on the approved list.
// The run-time pass catches a setting turned off, a folder removed from the
// list or an approval removed while the job waited.

import type { OwnCommandSpec } from '../../../shared/ipc/types';
import { checkCommandFolder, NOT_ALLOWED, type FolderFs } from './folder-match';
import { resolveProgram, type ProgramFs } from './resolve-program';
import { commandIdentity, sameCommand, type CommandIdentity } from './command-identity';
import type { ApprovedCommand } from './own-command-settings';
import { codeLoadingError } from './code-loading-check';

export const COMMANDS_OFF = 'Running commands is turned off. Turn it on in VidTSX: Settings > Outside access.';
export const NOT_APPROVED = 'This command is not approved for this folder.';

export interface GateSettings {
  enabled(): boolean;
  folders(): string[];
  approvals(): ApprovedCommand[];
}

export interface GateDeps {
  settings: GateSettings;
  env: NodeJS.ProcessEnv;
  folderFs?: FolderFs;
  programFs?: ProgramFs;
  platform?: NodeJS.Platform;
}

export type GateResult =
  | { ok: true; folder: string; programFile: string; identity: CommandIdentity; approved: boolean }
  | { ok: false; status: 400 | 403; field: 'folder' | 'command'; error: string };

/** Checks everything but the approval; `approved` says whether the list holds it. */
export async function checkCommand(spec: OwnCommandSpec, deps: GateDeps): Promise<GateResult> {
  if (!deps.settings.enabled()) return { ok: false, status: 403, field: 'command', error: COMMANDS_OFF };
  const folder = await checkCommandFolder(spec.folder, deps.settings.folders(), deps.folderFs, deps.platform);
  if (!folder.ok) return { ok: false, status: folder.error === NOT_ALLOWED ? 403 : 400, field: 'folder', error: folder.error };
  const program = await resolveProgram(spec.program, folder.folder, deps.env, deps.programFs, deps.platform);
  if (!program.ok) return { ok: false, status: 400, field: 'command', error: program.error };
  const loading = codeLoadingError(folder.folder, program.file, spec.args, deps.platform);
  if (loading) return { ok: false, status: 400, field: 'command', error: loading };
  const identity = commandIdentity(folder.folder, program.file, spec.args);
  const approved = deps.settings.approvals().some((a) => sameCommand(a, identity, deps.platform));
  return { ok: true, folder: folder.folder, programFile: program.file, identity, approved };
}
