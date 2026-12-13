// The library folder setting's calls: input checks and plain answers. The work
// is in services/library/library-switch.ts.

import { shell } from 'electron';
import type {
  LibraryFolderCheckResponse,
  LibraryFolderPathRequest,
  LibraryFolderPickResponse,
  LibraryFolderRestartRequest,
  LibraryFolderRestartResponse,
  LibraryFolderSimpleResponse,
  LibraryFolderStateResponse,
  LibraryFolderSwitchRequest,
} from '../../shared/ipc/types';
import { logEngine } from '../../logging/log-engine';
import { librarySwitch, restartForLibraryFolder } from '../services/library/library-folder-app';
import { LibraryCopyError } from '../services/library/library-copy-errors';
import { LibraryFolderMissingError } from '../services/library/library-dir';
import { getLibraryRoot } from '../services/library/library-paths';
import { createLibraryFolder } from '../services/library/library-root-check';
import { showOpenDialogForSender } from '../utils/open-dialog';

const log = logEngine.createLogger('LibraryFolder');
const BAD_PATH = 'Type the full path of a folder, such as D:\\My library.';

/** A refusal is the user's answer; anything else is logged and said plainly. */
function failure(err: unknown, fallback: string): { success: false; error: string } {
  if (err instanceof LibraryCopyError || err instanceof LibraryFolderMissingError) {
    return { success: false, error: err.message };
  }
  log.error(fallback, err);
  return { success: false, error: fallback };
}

function isPath(value: unknown): value is string | null {
  return value === null || (typeof value === 'string' && value.trim() !== '' && value.length <= 1_000);
}

async function changed(action: () => Promise<void> | void, fallback: string): Promise<LibraryFolderStateResponse> {
  try {
    await action();
    return { success: true, state: librarySwitch.look() };
  } catch (err) {
    return failure(err, fallback);
  }
}

export function handleLibraryFolderState(): Promise<LibraryFolderStateResponse> {
  return changed(() => undefined, "The library folder setting couldn't be read.");
}

export async function handleLibraryFolderCheck(
  _event: Electron.IpcMainInvokeEvent,
  data: LibraryFolderPathRequest | undefined,
): Promise<LibraryFolderCheckResponse> {
  if (!data || !isPath(data.path)) return { success: false, error: BAD_PATH };
  try {
    return { success: true, check: await librarySwitch.check(data.path) };
  } catch (err) {
    return failure(err, "The folder couldn't be checked. Try again.");
  }
}

export async function handleLibraryFolderCreate(
  _event: Electron.IpcMainInvokeEvent,
  data: LibraryFolderPathRequest | undefined,
): Promise<LibraryFolderCheckResponse> {
  if (!data || !isPath(data.path) || data.path === null) return { success: false, error: BAD_PATH };
  try {
    // Only a folder that could then be used is created.
    const before = await librarySwitch.check(data.path);
    if (before.problem || before.kind !== 'missing') return { success: true, check: before };
    await createLibraryFolder(data.path);
    return { success: true, check: await librarySwitch.check(data.path) };
  } catch (err) {
    return failure(err, "The folder couldn't be created. Check the path, or choose another place.");
  }
}

export async function handleLibraryFolderPick(event: Electron.IpcMainInvokeEvent): Promise<LibraryFolderPickResponse> {
  try {
    const result = await showOpenDialogForSender(event.sender, {
      title: 'Choose a library folder',
      properties: ['openDirectory', 'createDirectory'],
    });
    return { path: result.canceled ? null : (result.filePaths[0] ?? null) };
  } catch (err) {
    log.error('The folder picker did not open', err);
    return { path: null };
  }
}

export async function handleLibraryFolderSwitch(
  _event: Electron.IpcMainInvokeEvent,
  data: LibraryFolderSwitchRequest | undefined,
): Promise<LibraryFolderStateResponse> {
  if (!data || !isPath(data.path) || (data.mode !== 'copy' && data.mode !== 'use')) {
    return { success: false, error: BAD_PATH };
  }
  return changed(() => librarySwitch.start(data.path, data.mode), "The folder change couldn't start. Try again.");
}

export function handleLibraryFolderStop(): Promise<LibraryFolderStateResponse> {
  return changed(() => librarySwitch.stop(), "The copy couldn't be stopped. Try again.");
}

export function handleLibraryFolderContinue(): Promise<LibraryFolderStateResponse> {
  return changed(() => librarySwitch.resume(), "The copy couldn't continue. Try again.");
}

export function handleLibraryFolderCancel(): Promise<LibraryFolderStateResponse> {
  return changed(
    () => librarySwitch.cancel(),
    "The unfinished copy couldn't be removed. Close other apps that use it, then try again.",
  );
}

export function handleLibraryFolderOutcomeSeen(): Promise<LibraryFolderStateResponse> {
  return changed(() => librarySwitch.outcomeSeen(), "The library folder setting couldn't be read.");
}

export async function handleLibraryFolderRestart(
  _event: Electron.IpcMainInvokeEvent,
  data: LibraryFolderRestartRequest | undefined,
): Promise<LibraryFolderRestartResponse> {
  try {
    return await restartForLibraryFolder(data?.force === true);
  } catch (err) {
    return failure(err, "The Studio couldn't restart. Close it and open it again to finish.");
  }
}

export async function handleLibraryFolderOpen(): Promise<LibraryFolderSimpleResponse> {
  try {
    const problem = await shell.openPath(getLibraryRoot());
    if (problem) throw new Error(problem);
    return { success: true };
  } catch (err) {
    return failure(err, "The folder couldn't be opened. Check that its drive is connected.");
  }
}
