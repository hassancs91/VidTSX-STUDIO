import { beforeEach, describe, expect, it, vi } from 'vitest';
import { isLocalVideoExperimental } from '@shared/feature-flags';
import { LOCAL_VIDEO_PROVIDER_ID, localVideoNotice } from './local-video-notice';

vi.mock('@shared/feature-flags', () => ({ isLocalVideoExperimental: vi.fn() }));

const experimental = vi.mocked(isLocalVideoExperimental);

describe('localVideoNotice', () => {
  beforeEach(() => {
    experimental.mockReset();
  });

  it('names the provider id main registers local video under', () => {
    // src/main/services/video-init.ts: LOCAL_VIDEO_PROVIDER_ID = 'local'
    expect(LOCAL_VIDEO_PROVIDER_ID).toBe('local');
  });

  it('switch on + the local provider: the badge and the one quiet line', () => {
    experimental.mockReturnValue(true);
    expect(localVideoNotice('local')).toEqual({
      badge: 'Experimental',
      tone: 'warn',
      line: 'Local video is experimental in this version: it can be slow, and it may fail on some graphics cards.',
    });
  });

  it('switch on + a cloud provider or no provider: nothing', () => {
    experimental.mockReturnValue(true);
    expect(localVideoNotice('fal')).toBeNull();
    expect(localVideoNotice('byteplus')).toBeNull();
    expect(localVideoNotice(null)).toBeNull();
    expect(localVideoNotice('')).toBeNull();
  });

  it('switch off: nothing, also on the local provider', () => {
    experimental.mockReturnValue(false);
    expect(localVideoNotice('local')).toBeNull();
    expect(localVideoNotice('fal')).toBeNull();
  });

  it('reads the switch on every call', () => {
    experimental.mockReturnValue(false);
    expect(localVideoNotice('local')).toBeNull();
    experimental.mockReturnValue(true);
    expect(localVideoNotice('local')).not.toBeNull();
  });
});
