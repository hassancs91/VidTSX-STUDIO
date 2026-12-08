// IPC for own-command jobs (T36): Settings reads and changes the on/off switch
// and the allowed folders, picks a folder, and a Queue row opens a command
// job's log. Every value is checked in main; failures are logged with detail
// and the screen gets a plain message.

import fs from 'fs';
import { app, shell, type IpcMainInvokeEvent } from 'electron';
import type { OwnCommandsPickResponse, OwnCommandsResponse, OwnCommandsState, RenderQueueActionResponse } from '@shared/ipc/types';
import { approvalsByFolder } from '../services/own-command/approval-rules';
import { logEngine } from '../../logging/log-engine';
import { ownCommandSettings } from '../services/own-command/own-command-settings';
import { checkSettingsChange } from '../services/own-command/settings-change';
import { getRenderQueue } from '../services/render-queue';
import { showOpenDialogForSender } from '../utils/open-dialog';
import { checkJobRequest } from '../services/render-queue/validate-queue-request';

const log = logEngine.createLogger('OwnCommands');

export const ownCommandsState = (): OwnCommandsState => ({
  enabled: ownCommandSettings.enabled(),
  folders: ownCommandSettings.folders(),
  approvals: approvalsByFolder(ownCommandSettings.approvals()),
});
const state = ownCommandsState;

export async function handleOwnCommandsGet(): Promise<OwnCommandsResponse> {
  try {
    return { success: true, state: state() };
  } catch (err) {
    log.error('Could not read the own-command settings', err);
    return { success: false, error: 'Could not read the command settings.' };
  }
}

export async function handleOwnCommandsSet(_e: IpcMainInvokeEvent, data: unknown): Promise<OwnCommandsResponse> {
  try {
    const checked = await checkSettingsChange(data);
    if (!checked.ok) return { success: false, error: checked.error, state: state() };
    if (checked.change.folders !== undefined) ownCommandSettings.saveFolders(checked.change.folders);
    if (checked.change.enabled !== undefined) ownCommandSettings.setEnabled(checked.change.enabled);
    log.info('Own-command settings changed', { enabled: checked.change.enabled, folders: checked.change.folders?.length });
    return { success: true, state: state() };
  } catch (err) {
    log.error('Could not change the own-command settings', err);
    return { success: false, error: 'Could not save the command settings.' };
  }
}

export async function handleOwnCommandsPickFolder(e: IpcMainInvokeEvent): Promise<OwnCommandsPickResponse> {
  try {
    // Automated runs of the unpackaged app name the folder instead of the dialog.
    const standIn = app.isPackaged ? undefined : process.env.VIDTSX_FOLDER_PICK;
    if (standIn) return { success: true, folder: standIn };
    const res = await showOpenDialogForSender(e.sender, { title: 'Allow commands in this folder', properties: ['openDirectory'] });
    if (res.canceled || res.filePaths.length === 0) return { success: true, cancelled: true };
    return { success: true, folder: res.filePaths[0] };
  } catch (err) {
    log.error('The folder picker failed', err);
    return { success: false, error: 'Could not open the folder picker.' };
  }
}

/** Open a command job's full log (looked up by job id, never by a path). */
export async function handleRenderQueueOpenLog(_e: IpcMainInvokeEvent, data: unknown): Promise<RenderQueueActionResponse> {
  try {
    const check = checkJobRequest(data);
    if (!check.ok) return { success: false, error: check.error };
    const job = getRenderQueue().get(check.value.id);
    if (!job?.logPath || !fs.existsSync(job.logPath)) return { success: false, error: 'This job has no log yet.' };
    const problem = await shell.openPath(job.logPath);
    if (problem) {
      log.warn('Could not open a command log', { jobId: job.id, problem });
      return { success: false, error: 'Could not open the log.' };
    }
    return { success: true };
  } catch (err) {
    log.error('Opening a command log failed', err);
    return { success: false, error: 'Could not open the log.' };
  }
}
