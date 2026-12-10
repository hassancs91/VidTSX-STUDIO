// Reads and writes Settings > Background in the settings database. The rules
// about what is allowed live in background-rules.ts.

import { getValue, setValue } from '../settings-db';
import type { BackgroundSettings } from '../../../shared/ipc/types';
import { backgroundFromStored, checkBackgroundChange, type BackgroundCheck } from './background-rules';

const KEYS: Record<keyof BackgroundSettings, string> = {
  closeToTray: 'backgroundCloseToTray',
  startWithWindows: 'backgroundStartWithWindows',
  startMinimized: 'backgroundStartMinimized',
};

const NOTICE_KEY = 'backgroundTrayNoticeShown';

export function readBackgroundSettings(): BackgroundSettings {
  return backgroundFromStored({
    closeToTray: getValue<unknown>(KEYS.closeToTray),
    startWithWindows: getValue<unknown>(KEYS.startWithWindows),
    startMinimized: getValue<unknown>(KEYS.startMinimized),
  });
}

/** Check a change without saving it. */
export function checkBackgroundSettings(change: unknown): BackgroundCheck {
  return checkBackgroundChange(readBackgroundSettings(), change);
}

/** Save checked settings. */
export function writeBackgroundSettings(settings: BackgroundSettings): void {
  for (const field of Object.keys(KEYS) as Array<keyof BackgroundSettings>) {
    setValue(KEYS[field], settings[field]);
  }
}

/** The "still running in the tray" notice is shown once per profile. */
export const trayNoticeFlag = {
  shown: (): boolean => getValue<unknown>(NOTICE_KEY) === true,
  markShown: (): void => setValue(NOTICE_KEY, true),
};
