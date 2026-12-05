/**
 * Review T05 finding (task T81): on a machine below MOSS-Image's hard floors
 * the catalogue card only says "Too big"; the "can't run on this computer"
 * reason that names what is missing lives in the badge's hover tooltip, which
 * a keyboard or touch user never sees, and the 9.4 GB Download stays offered.
 */
import { describe, expect, it } from 'vitest';
import { applyHardFloor } from '@shared/model-library/fit-floor';
import type { FitResult } from '@shared/model-library/fit';
import { fitBadgeView } from './model-row-labels';

const OFFLOAD: FitResult = { level: 'offload', canOffload: true, reason: 'Runs with its text encoder on the CPU (slower).', neededVramGB: 9.4 };
const MOSS_FLOOR = { label: 'MOSS-Image', minVramGB: 6, minRamGB: 16 };

describe('fit badge of a hard-floor refusal (T81)', () => {
  const refused = applyHardFloor(OFFLOAD, MOSS_FLOOR, { vramGB: 4, ramGB: 32 });

  it('the floor turns the verdict into a refusal (normal case)', () => {
    expect(refused.level).toBe('wont-fit');
    expect(fitBadgeView(refused)?.tone).toBe('error');
  });

  it.fails('shows the "can\'t run on this computer" reason as visible text, not only as a tooltip', () => {
    const view = fitBadgeView(refused) as unknown as Record<string, unknown>;
    expect(view.detail).toBe(refused.reason);
  });
});
