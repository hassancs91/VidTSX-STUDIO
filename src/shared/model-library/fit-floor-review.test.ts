/**
 * Review T05 findings (task T77) on MOSS-Image's hard floors (6 GB GPU / 16 GB RAM).
 *
 * 1. The 16 GB RAM floor is applied whatever the card. T04's own measurement
 *    shows the RAM need depends on the plan: with nothing moved off the GPU
 *    (a 12-16 GB card) sd-cli peaked at 1.08 GB of RAM on the T4; only the
 *    encoder-on-CPU / offload plans hold 5.5-9.7 GB. A 16 GB card with 8 GB of
 *    RAM is refused although the measured run needs ~1 GB.
 * 2. The 1 GB slack lets a 5 GB card through the 6 GB GPU floor (5 + 1 is not
 *    under 6), although the floor is a measured minimum.
 */
import { describe, expect, it } from 'vitest';
import { missingForFloor, type HardFloor } from './fit-floor';

const MOSS_FLOOR: HardFloor = { label: 'MOSS-Image', minVramGB: 6, minRamGB: 16 };

describe('MOSS-Image hard floor (T77)', () => {
  it.fails('does not refuse a 16 GB card on 8 GB of RAM (the all-on-GPU plan measured ~1 GB of RAM)', () => {
    expect(missingForFloor(MOSS_FLOOR, { vramGB: 16, ramGB: 8 })).toEqual([]);
  });

  it.fails('refuses a 5 GB card under the measured 6 GB GPU floor', () => {
    expect(missingForFloor(MOSS_FLOOR, { vramGB: 5, ramGB: 32 })).toHaveLength(1);
  });
});
