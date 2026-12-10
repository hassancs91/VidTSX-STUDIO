import { describe, expect, it } from 'vitest';
import { MODEL_SWITCH_ANNOUNCE_WINDOW_MS, shouldAnnounceModelSwitch } from './model-switch';

// The list of provider B arrived half a second after the user picked provider B
// in the panel; the model picked before belongs to provider A.
const base = { modelIds: ['b1', 'b2'], pickedId: 'a1', userSwitchedAt: 1_000, now: 1_500 };

describe('shouldAnnounceModelSwitch', () => {
  it('announces the re-pick that follows a provider change the user made in the panel', () => {
    expect(shouldAnnounceModelSwitch(base)).toBe(true);
  });

  it('stays silent when the list reloaded by itself (another screen, a provider that fell over)', () => {
    expect(shouldAnnounceModelSwitch({ ...base, userSwitchedAt: null })).toBe(false);
  });

  it('stays silent on the first load of the panel (nothing picked yet, nothing the user did)', () => {
    expect(shouldAnnounceModelSwitch({ ...base, pickedId: '', userSwitchedAt: null })).toBe(false);
  });

  it('stays silent when the picked model is still in the list', () => {
    expect(shouldAnnounceModelSwitch({ ...base, pickedId: 'b2' })).toBe(false);
  });

  it('stays silent on an empty list', () => {
    expect(shouldAnnounceModelSwitch({ ...base, modelIds: [] })).toBe(false);
  });

  it("forgets the user's change once the window has passed", () => {
    const at = base.userSwitchedAt;
    expect(shouldAnnounceModelSwitch({ ...base, now: at + MODEL_SWITCH_ANNOUNCE_WINDOW_MS })).toBe(true);
    expect(shouldAnnounceModelSwitch({ ...base, now: at + MODEL_SWITCH_ANNOUNCE_WINDOW_MS + 1 })).toBe(false);
  });

  it('ignores a mark that lies in the future (the clock moved back)', () => {
    expect(shouldAnnounceModelSwitch({ ...base, now: 500 })).toBe(false);
  });
});
