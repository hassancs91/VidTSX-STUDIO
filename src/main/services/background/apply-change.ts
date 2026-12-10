// Applies a Settings > Background change (T24/T25): check it, register or
// remove the start-up entry when "Start with Windows" changed, and only then
// save. A refusal or a failed registration saves nothing.

import type { BackgroundSettings } from '../../../shared/ipc/types';
import type { BackgroundCheck } from './background-rules';
import type { LoginItemResult } from './login-item';

export interface ApplyChangeDeps {
  current(): BackgroundSettings;
  check(change: unknown): BackgroundCheck;
  write(settings: BackgroundSettings): void;
  loginItem(startWithWindows: boolean): LoginItemResult;
  log: {
    info(msg: string, ctx?: Record<string, unknown>): void;
    warn(msg: string, ctx?: Record<string, unknown>): void;
    error(msg: string, err?: unknown, ctx?: Record<string, unknown>): void;
  };
}

export type ApplyChangeResult = { success: true; settings: BackgroundSettings } | { success: false; error: string };

export function applyBackgroundChange(change: unknown, deps: ApplyChangeDeps): ApplyChangeResult {
  const checked = deps.check(change);
  if (!checked.ok) {
    deps.log.info('Background settings change refused', { reason: checked.error });
    return { success: false, error: checked.error };
  }
  if (checked.settings.startWithWindows !== deps.current().startWithWindows) {
    const registered = deps.loginItem(checked.settings.startWithWindows);
    if (!registered.ok) {
      deps.log.error('Could not change the start-with-Windows entry', undefined, { wanted: checked.settings.startWithWindows, reason: registered.error });
      return { success: false, error: registered.error };
    }
    deps.log.info(registered.registered ? 'Registered to start with Windows' : 'Start with Windows entry not registered', {
      startWithWindows: checked.settings.startWithWindows,
    });
    if (!registered.confirmed) {
      // The entry is written; only the read-back disagrees, so a warning (T142).
      deps.log.warn('Windows did not confirm the start-with-Windows change on read-back; the change is kept', {
        startWithWindows: checked.settings.startWithWindows,
        readBack: registered.readBack,
      });
    }
  }
  deps.write(checked.settings);
  deps.log.info('Background settings changed', { ...checked.settings });
  return { success: true, settings: checked.settings };
}
