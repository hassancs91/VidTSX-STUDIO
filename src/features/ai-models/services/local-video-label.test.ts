import { beforeEach, describe, expect, it, vi } from 'vitest';
import { isLocalVideoExperimental } from '@shared/feature-flags';
import { localVideoExperimentalLabel } from './local-video-label';

vi.mock('@shared/feature-flags', () => ({ isLocalVideoExperimental: vi.fn() }));

const experimental = vi.mocked(isLocalVideoExperimental);

describe('localVideoExperimentalLabel', () => {
  beforeEach(() => {
    experimental.mockReset();
  });

  it('switch on: an "Experimental" badge in the warning tone, the reason in its title', () => {
    experimental.mockReturnValue(true);
    expect(localVideoExperimentalLabel()).toEqual({
      label: 'Experimental',
      tone: 'warn',
      title: 'Local video is experimental in this version: it can be slow, and it may fail on some graphics cards.',
    });
  });

  it('switch off: nothing to draw', () => {
    experimental.mockReturnValue(false);
    expect(localVideoExperimentalLabel()).toBeNull();
  });

  it('reads the switch on every call', () => {
    experimental.mockReturnValue(true);
    expect(localVideoExperimentalLabel()).not.toBeNull();
    experimental.mockReturnValue(false);
    expect(localVideoExperimentalLabel()).toBeNull();
  });
});
