import { describe, expect, it } from 'vitest';
import { applyHardFloor, missingForFloor, type HardFloor } from './fit-floor';
import type { FitResult } from './fit';

const FLOOR: HardFloor = { label: 'MOSS-Image', minVramGB: 6, minRamGB: 16 };
const OFFLOAD: FitResult = { level: 'offload', canOffload: true, reason: 'Too big — will offload.', neededVramGB: 10.5 };

describe('missingForFloor', () => {
  it('names the GPU when the card is under the floor', () => {
    expect(missingForFloor(FLOOR, { vramGB: 4, ramGB: 32 })).toEqual([
      'a graphics card with at least 6 GB of memory (yours has 4 GB)',
    ]);
  });

  it('names the system memory when RAM is under the floor', () => {
    expect(missingForFloor(FLOOR, { vramGB: 8, ramGB: 7.8 })).toEqual([
      'at least 16 GB of system memory (this computer has 7.8 GB)',
    ]);
  });

  it('a nominal 16 GB machine (15.8 GiB detected) meets a 16 GB floor', () => {
    expect(missingForFloor(FLOOR, { vramGB: 6, ramGB: 15.8 })).toEqual([]);
  });

  it('unknown hardware is never refused', () => {
    expect(missingForFloor(FLOOR, { vramGB: null, ramGB: null })).toEqual([]);
    expect(missingForFloor(FLOOR, {})).toEqual([]);
  });
});

describe('applyHardFloor', () => {
  it('no floor: the verdict is unchanged', () => {
    expect(applyHardFloor(OFFLOAD, null, { vramGB: 2, ramGB: 4 })).toBe(OFFLOAD);
  });

  it('meets the floor: the verdict is unchanged', () => {
    expect(applyHardFloor(OFFLOAD, FLOOR, { vramGB: 6, ramGB: 16 })).toBe(OFFLOAD);
  });

  it('under both floors: wont-fit, and the message names both', () => {
    const fit = applyHardFloor(OFFLOAD, FLOOR, { vramGB: 4, ramGB: 8 });
    expect(fit.level).toBe('wont-fit');
    expect(fit.canOffload).toBe(false);
    expect(fit.reason).toBe(
      "MOSS-Image can't run on this computer: it needs a graphics card with at least 6 GB of memory (yours has 4 GB) and at least 16 GB of system memory (this computer has 8 GB).",
    );
    expect(fit.neededVramGB).toBe(10.5);
  });
});
