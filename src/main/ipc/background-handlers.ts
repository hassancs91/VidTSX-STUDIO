// IPC for Settings > Background (T24/T25): read the settings, and change them.
// Values are checked in the main process; a refused change keeps the old
// value and gets a plain message.

import type { IpcMainInvokeEvent } from 'electron';
import { logEngine } from '../../logging/log-engine';
import { canStartWithWindows, getBackgroundSettings, setBackgroundSettings } from '../services/background';
import type { BackgroundSettingsResponse } from '../../shared/ipc/types';

const log = logEngine.createLogger('BackgroundIpc');

export async function handleBackgroundSettingsGet(): Promise<BackgroundSettingsResponse> {
  try {
    return { success: true, settings: getBackgroundSettings(), canStartWithWindows: canStartWithWindows() };
  } catch (err) {
    log.error('Reading the background settings failed', err);
    return { success: false, error: 'Could not read the background settings. See the log for details.' };
  }
}

export async function handleBackgroundSettingsSet(_e: IpcMainInvokeEvent, data: unknown): Promise<BackgroundSettingsResponse> {
  try {
    return { ...(await setBackgroundSettings(data)), canStartWithWindows: canStartWithWindows() };
  } catch (err) {
    log.error('Saving the background settings failed', err);
    return { success: false, error: 'Could not save the background settings. See the log for details.' };
  }
}
