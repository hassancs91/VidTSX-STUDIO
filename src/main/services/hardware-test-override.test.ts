import { describe, expect, it } from 'vitest';
import { parseFakeHardware } from './hardware-test-override';

describe('parseFakeHardware (T81 test stand-in)', () => {
  it('reads "<vram>,<ram>" in a dev app', () => {
    expect(parseFakeHardware('4,8', false)).toEqual({ vramGB: 4, ramGB: 8 });
    expect(parseFakeHardware('null,8', false)).toEqual({ vramGB: null, ramGB: 8 });
  });

  it('is ignored in a packaged app and when unset', () => {
    expect(parseFakeHardware('4,8', true)).toBeNull();
    expect(parseFakeHardware(undefined, false)).toBeNull();
  });

  it('ignores malformed values', () => {
    expect(parseFakeHardware('4', false)).toBeNull();
    expect(parseFakeHardware('a,8', false)).toBeNull();
    expect(parseFakeHardware('-1,8', false)).toBeNull();
    expect(parseFakeHardware('4,8,2', false)).toBeNull();
  });
});
