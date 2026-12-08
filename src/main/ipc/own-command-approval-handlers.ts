// IPC for a command's approval (T37, D9): the waiting asks, yes, no, and
// removing an approved command in Settings. These handlers are the only way
// to approve a command: the door and its MCP tools have no such call. Every
// value is checked here; failures are logged with detail and the screen gets
// a plain message.

import type { IpcMainInvokeEvent } from 'electron';
import type { OwnCommandAsksResponse, OwnCommandsResponse, RenderQueueActionResponse } from '@shared/ipc/types';
import { logEngine } from '../../logging/log-engine';
import { getApprovalService } from '../services/own-command/approvals-app';
import { checkJobRequest } from '../services/render-queue/validate-queue-request';
import { ownCommandsState } from './own-command-handlers';

const log = logEngine.createLogger('OwnCommands');

export async function handleOwnCommandsAsks(): Promise<OwnCommandAsksResponse> {
  try {
    return { success: true, asks: getApprovalService().asks() };
  } catch (err) {
    log.error('Could not read the commands waiting for approval', err);
    return { success: false, error: 'Could not read the commands waiting for your approval.' };
  }
}

export async function handleOwnCommandsApprove(_e: IpcMainInvokeEvent, data: unknown): Promise<RenderQueueActionResponse> {
  try {
    const check = checkJobRequest(data);
    if (!check.ok) return { success: false, error: check.error };
    const answer = await getApprovalService().approve(check.value.id);
    return answer.ok ? { success: true } : { success: false, error: answer.error };
  } catch (err) {
    log.error('Approving a command failed', err);
    return { success: false, error: 'Could not approve the command.' };
  }
}

export async function handleOwnCommandsDeny(_e: IpcMainInvokeEvent, data: unknown): Promise<RenderQueueActionResponse> {
  try {
    const check = checkJobRequest(data);
    if (!check.ok) return { success: false, error: check.error };
    const answer = getApprovalService().deny(check.value.id);
    return answer.ok ? { success: true } : { success: false, error: answer.error };
  } catch (err) {
    log.error('Refusing a command failed', err);
    return { success: false, error: 'Could not refuse the command.' };
  }
}

const APPROVAL_ID = /^[A-Za-z0-9-]{1,64}$/;

export async function handleOwnCommandsRemoveApproval(_e: IpcMainInvokeEvent, data: unknown): Promise<OwnCommandsResponse> {
  try {
    const id = typeof data === 'object' && data !== null ? (data as Record<string, unknown>).id : undefined;
    if (typeof id !== 'string' || !APPROVAL_ID.test(id)) return { success: false, error: 'The change was not understood.', state: ownCommandsState() };
    const answer = getApprovalService().remove(id);
    return answer.ok ? { success: true, state: ownCommandsState() } : { success: false, error: answer.error, state: ownCommandsState() };
  } catch (err) {
    log.error('Removing an approved command failed', err);
    return { success: false, error: 'Could not remove the approved command.' };
  }
}
