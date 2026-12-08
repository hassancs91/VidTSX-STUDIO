import { describe, expect, it } from 'vitest';
import { backgroundFromStored, checkBackgroundChange, DEFAULT_BACKGROUND_SETTINGS } from './background-rules';

describe('background settings rules', () => {
  it('is off by default and reads anything but true as off', () => {
    expect(DEFAULT_BACKGROUND_SETTINGS.closeToTray).toBe(false);
    expect(backgroundFromStored({ closeToTray: undefined }).closeToTray).toBe(false);
    expect(backgroundFromStored({ closeToTray: 'true' }).closeToTray).toBe(false);
    expect(backgroundFromStored({ closeToTray: 1 }).closeToTray).toBe(false);
    expect(backgroundFromStored({ closeToTray: true }).closeToTray).toBe(true);
  });

  it('accepts a boolean change', () => {
    expect(checkBackgroundChange({ closeToTray: false }, { closeToTray: true })).toEqual({ ok: true, settings: { closeToTray: true } });
  });

  it('refuses a non-boolean, an unknown field, an empty change and a non-object', () => {
    const current = { closeToTray: false };
    expect(checkBackgroundChange(current, { closeToTray: 'yes' })).toEqual({ ok: false, error: 'Keep running in the tray must be on or off.' });
    expect(checkBackgroundChange(current, { closeToTray: true, debug: true })).toMatchObject({ ok: false, error: 'That background setting does not exist.' });
    expect(checkBackgroundChange(current, {})).toMatchObject({ ok: false });
    expect(checkBackgroundChange(current, null)).toMatchObject({ ok: false });
    expect(checkBackgroundChange(current, [true])).toMatchObject({ ok: false });
    expect(checkBackgroundChange(current, "'; DROP TABLE app_settings; --")).toMatchObject({ ok: false });
  });
});
