// The rules for Settings > Background: what a stored value means and what a
// change may hold. Pure, so they are tested without Electron or a database.

import type { BackgroundSettings } from '../../../shared/ipc/types';

/** Off by default (D4): a missing or damaged value never keeps the app running hidden. */
export const DEFAULT_BACKGROUND_SETTINGS: BackgroundSettings = { closeToTray: false };

export type BackgroundCheck = { ok: true; settings: BackgroundSettings } | { ok: false; error: string };

const LABELS: Record<keyof BackgroundSettings, string> = {
  closeToTray: 'Keep running in the tray',
};

/** Stored values -> settings; anything that is not exactly true reads as off. */
export function backgroundFromStored(stored: Record<keyof BackgroundSettings, unknown>): BackgroundSettings {
  return { closeToTray: stored.closeToTray === true };
}

/** Check a change against the current settings. Unknown fields and non-boolean values are refused. */
export function checkBackgroundChange(current: BackgroundSettings, change: unknown): BackgroundCheck {
  if (typeof change !== 'object' || change === null || Array.isArray(change)) {
    return { ok: false, error: 'Nothing to change was sent.' };
  }
  const entries = Object.entries(change as Record<string, unknown>);
  if (entries.length === 0) return { ok: false, error: 'Nothing to change was sent.' };
  const next: BackgroundSettings = { ...current };
  for (const [key, value] of entries) {
    if (!(key in LABELS)) return { ok: false, error: 'That background setting does not exist.' };
    const field = key as keyof BackgroundSettings;
    if (typeof value !== 'boolean') return { ok: false, error: `${LABELS[field]} must be on or off.` };
    next[field] = value;
  }
  return { ok: true, settings: next };
}
