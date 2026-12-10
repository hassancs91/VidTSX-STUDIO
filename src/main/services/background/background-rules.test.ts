import { describe, expect, it } from 'vitest';
import { backgroundFromStored, checkBackgroundChange, DEFAULT_BACKGROUND_SETTINGS } from './background-rules';

describe('background settings rules', () => {
  it('is off by default and reads anything but true as off', () => {
    expect(DEFAULT_BACKGROUND_SETTINGS).toEqual({ closeToTray: false, startWithWindows: false, startMinimized: false });
    expect(backgroundFromStored({ closeToTray: undefined, startWithWindows: undefined, startMinimized: undefined })).toEqual(DEFAULT_BACKGROUND_SETTINGS);
    expect(backgroundFromStored({ closeToTray: 'true', startWithWindows: 1, startMinimized: {} })).toEqual(DEFAULT_BACKGROUND_SETTINGS);
    expect(backgroundFromStored({ closeToTray: true, startWithWindows: true, startMinimized: true })).toEqual({ closeToTray: true, startWithWindows: true, startMinimized: true });
  });

  it('accepts a boolean change', () => {
    expect(checkBackgroundChange(DEFAULT_BACKGROUND_SETTINGS, { closeToTray: true })).toEqual({ ok: true, settings: { ...DEFAULT_BACKGROUND_SETTINGS, closeToTray: true } });
  });

  it('changes Start minimized only while Start with Windows is on', () => {
    const off = DEFAULT_BACKGROUND_SETTINGS;
    expect(checkBackgroundChange(off, { startMinimized: true })).toEqual({ ok: false, error: 'Turn on Start with Windows first: Start minimized only applies to that start.' });
    expect(checkBackgroundChange(off, { startWithWindows: true, startMinimized: true })).toMatchObject({ ok: true, settings: { startWithWindows: true, startMinimized: true } });
    const on = { ...off, startWithWindows: true, startMinimized: true };
    // Turning Start with Windows off keeps Start minimized as it was (greyed out).
    expect(checkBackgroundChange(on, { startWithWindows: false })).toMatchObject({ ok: true, settings: { startWithWindows: false, startMinimized: true } });
    expect(checkBackgroundChange({ ...on, startWithWindows: false }, { startMinimized: false })).toMatchObject({ ok: false });
  });

  it('refuses a non-boolean, an unknown field, an empty change and a non-object', () => {
    const current = DEFAULT_BACKGROUND_SETTINGS;
    expect(checkBackgroundChange(current, { closeToTray: 'yes' })).toEqual({ ok: false, error: 'Keep running in the tray must be on or off.' });
    expect(checkBackgroundChange(current, { closeToTray: true, debug: true })).toMatchObject({ ok: false, error: 'That background setting does not exist.' });
    expect(checkBackgroundChange(current, {})).toMatchObject({ ok: false });
    expect(checkBackgroundChange(current, null)).toMatchObject({ ok: false });
    expect(checkBackgroundChange(current, [true])).toMatchObject({ ok: false });
    expect(checkBackgroundChange(current, { startWithWindows: 'on' })).toEqual({ ok: false, error: 'Start with Windows must be on or off.' });
    expect(checkBackgroundChange(current, JSON.parse('{"__proto__": true}'))).toMatchObject({ ok: false });
    expect(checkBackgroundChange(current, "'; DROP TABLE app_settings; --")).toMatchObject({ ok: false });
  });
});
