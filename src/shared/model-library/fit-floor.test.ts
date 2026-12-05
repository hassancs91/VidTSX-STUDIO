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

describe('floor rules from the T04 measurements (T77)', () => {
  const MOSS: HardFloor = { label: 'MOSS-Image', minVramGB: 6, minRamGB: 16, ramFloorWaivedAtVramGB: 12 };

  it('a 16 GB or 12 GB card on 8 GB of RAM is not refused (nothing moves off the GPU)', () => {
    expect(missingForFloor(MOSS, { vramGB: 16, ramGB: 8 })).toEqual([]);
    expect(missingForFloor(MOSS, { vramGB: 12, ramGB: 7.8 })).toEqual([]);
  });

  it('a 6 GB or 8 GB card on 8 GB of RAM is still refused on RAM', () => {
    expect(missingForFloor(MOSS, { vramGB: 6, ramGB: 8 })).toEqual([
      'at least 16 GB of system memory (this computer has 8 GB)',
    ]);
    expect(missingForFloor(MOSS, { vramGB: 8, ramGB: 8 })).toHaveLength(1);
  });

  it('a 5 GB card is refused with the GPU message; 5.8-6.0 GB is not', () => {
    expect(missingForFloor(MOSS, { vramGB: 5, ramGB: 32 })).toEqual([
      'a graphics card with at least 6 GB of memory (yours has 5 GB)',
    ]);
    expect(missingForFloor(MOSS, { vramGB: 5.8, ramGB: 32 })).toEqual([]);
    expect(missingForFloor(MOSS, { vramGB: 6.0, ramGB: 32 })).toEqual([]);
  });

  it('unknown GPU keeps the RAM floor', () => {
    expect(missingForFloor(MOSS, { vramGB: null, ramGB: 8 })).toHaveLength(1);
  });

  it('Generate on a refused machine names what is missing', () => {
    const fit = applyHardFloor(OFFLOAD, MOSS, { vramGB: 4, ramGB: 8 });
    expect(fit.level).toBe('wont-fit');
    expect(fit.reason).toMatch(/graphics card with at least 6 GB.*16 GB of system memory/);
  });
});
