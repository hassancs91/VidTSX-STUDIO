// Reads and writes Settings > Background in the settings database. The rules
// about what is allowed live in background-rules.ts.

import { getValue, setValue } from '../settings-db';
import type { BackgroundSettings } from '../../../shared/ipc/types';
import { backgroundFromStored, checkBackgroundChange, type BackgroundCheck } from './background-rules';

const KEYS: Record<keyof BackgroundSettings, string> = {
  closeToTray: 'backgroundCloseToTray',
};

const NOTICE_KEY = 'backgroundTrayNoticeShown';

export function readBackgroundSettings(): BackgroundSettings {
  return backgroundFromStored({ closeToTray: getValue<unknown>(KEYS.closeToTray) });
}

/** Check a change and save it only when every value is allowed. */
export function saveBackgroundSettings(change: unknown): BackgroundCheck {
  const checked = checkBackgroundChange(readBackgroundSettings(), change);
  if (!checked.ok) return checked;
  for (const field of Object.keys(KEYS) as Array<keyof BackgroundSettings>) {
    setValue(KEYS[field], checked.settings[field]);
  }
  return checked;
}

/** The "still running in the tray" notice is shown once per profile. */
export const trayNoticeFlag = {
  shown: (): boolean => getValue<unknown>(NOTICE_KEY) === true,
  markShown: (): void => setValue(NOTICE_KEY, true),
};
