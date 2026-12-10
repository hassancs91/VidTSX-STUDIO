import { describe, expect, it, vi } from 'vitest';

vi.mock('@remotion/renderer', () => ({ makeCancelSignal: vi.fn(), renderStill: vi.fn(), selectComposition: vi.fn() }));
vi.mock('../../utils/paths', () => ({ getRemotionBinariesDir: () => null }));
vi.mock('../gl-backend-probe', () => ({ resolveGpuBackend: async () => undefined }));

import { cancelStill, clampStillFrame } from './run-still';

describe('run-still (T15)', () => {
  it('keeps the frame inside the composition', () => {
    expect(clampStillFrame(10, 30)).toBe(10);
    expect(clampStillFrame(99, 30)).toBe(29);
    expect(clampStillFrame(-5, 30)).toBe(0);
    expect(clampStillFrame(3.7, 30)).toBe(3);
  });

  it('cancelling a still that is not running says so', () => {
    expect(cancelStill('nothing-running')).toBe(false);
  });
});
