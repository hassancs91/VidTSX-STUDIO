import { describe, expect, it } from 'vitest';
import { isFeatureEnabled, isLocalVideoExperimental } from './feature-flags';

// The local video "experimental" label (release 2.0, plan C2). The switch
// ships ON. Hasan turns it off once his GPU test meets the target (a 5-second
// 480p clip in 5–8 minutes on a 6–8 GB card): flip this pin together with the
// switch, in the same commit.
describe('local video "experimental" switch', () => {
  it('ships on', () => {
    expect(isLocalVideoExperimental()).toBe(true);
  });

  it('is a registered flag, so a typo in the id cannot read as "off"', () => {
    expect(isFeatureEnabled('local-video-experimental')).toBe(true);
    expect(isFeatureEnabled('local-video-experimentl')).toBe(false);
  });
});
