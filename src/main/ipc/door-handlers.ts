// IPC for Settings > Outside access (T28). Main checks every value; the
// token reaches the window only through Show (door:token:show).

import { clipboard, type IpcMainInvokeEvent } from 'electron';
import { logEngine } from '../../logging/log-engine';
import { getDoor } from '../services/door';
import type { DoorSetupCopyResponse, DoorStateResponse, DoorTokenResponse } from '../../shared/ipc/types';

const log = logEngine.createLogger('DoorIpc');

export async function handleDoorStateGet(): Promise<DoorStateResponse> {
  try {
    return { success: true, state: getDoor().state() };
  } catch (err) {
    log.error('Reading the outside access settings failed', err);
    return { success: false, error: 'Could not read the outside access settings. See the log for details.' };
  }
}

export async function handleDoorSet(_e: IpcMainInvokeEvent, change: unknown): Promise<DoorStateResponse> {
  try {
    const result = await getDoor().set(change);
    return result.success ? { success: true, state: result.state } : { success: false, error: result.error, state: result.state };
  } catch (err) {
    log.error('Changing the outside access settings failed', err);
    return { success: false, error: 'Could not change the outside access settings. See the log for details.' };
  }
}

export async function handleDoorTokenShow(): Promise<DoorTokenResponse> {
  try {
    const token = getDoor().revealToken();
    if (!token) return { success: false, error: 'There is no token yet. Turn on outside access to make one.' };
    return { success: true, token };
  } catch (err) {
    log.error('Reading the door token failed', err);
    return { success: false, error: 'Could not read the token. See the log for details.' };
  }
}

export async function handleDoorTokenRegenerate(): Promise<DoorTokenResponse> {
  try {
    const result = await getDoor().regenerate();
    return result.success ? { success: true, state: result.state } : { success: false, error: result.error, state: result.state };
  } catch (err) {
    log.error('Making a new door token failed', err);
    return { success: false, error: 'Could not make a new token. See the log for details.' };
  }
}

/** T34: puts the Claude Code setup command (it holds the token) on the
 *  clipboard. The command is never logged or sent to the window. */
export async function handleDoorSetupCopy(): Promise<DoorSetupCopyResponse> {
  try {
    const command = getDoor().copySetupCommand();
    if (!command) return { success: false, error: 'There is no token yet. Turn on outside access to make one.', state: getDoor().state() };
    clipboard.writeText(command);
    log.info('Claude Code setup command copied');
    return { success: true, state: getDoor().state() };
  } catch (err) {
    log.error('Copying the Claude Code setup command failed', err);
    return { success: false, error: 'Could not copy the setup command. See the log for details.' };
  }
}
