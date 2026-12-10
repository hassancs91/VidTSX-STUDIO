import { describe, expect, it } from 'vitest';
import { decideClose, shouldShowTrayNotice } from './close-decision';

describe('close decision', () => {
  it('closes (quits) with the setting off, as before', () => {
    expect(decideClose({ closeToTray: false, quitting: false, trayReady: true })).toBe('close');
    expect(decideClose({ closeToTray: false, quitting: false, trayReady: false })).toBe('close');
  });

  it('hides with the setting on and a tray icon', () => {
    expect(decideClose({ closeToTray: true, quitting: false, trayReady: true })).toBe('hide');
  });

  it('closes when the tray icon could not be made, so the app is never lost', () => {
    expect(decideClose({ closeToTray: true, quitting: false, trayReady: false })).toBe('close');
  });

  it('closes while quitting even with the setting on', () => {
    expect(decideClose({ closeToTray: true, quitting: true, trayReady: true })).toBe('close');
  });

  it('shows the notice only on a hide not shown before', () => {
    expect(shouldShowTrayNotice('hide', false)).toBe(true);
    expect(shouldShowTrayNotice('hide', true)).toBe(false);
    expect(shouldShowTrayNotice('close', false)).toBe(false);
  });
});
