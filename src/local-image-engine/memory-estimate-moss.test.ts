/**
 * T04 — MOSS-Image's compute calibration against the GPU peaks measured on the
 * T4 (CUDA sd-cli, Q4_0, 1024², nvidia-smi minus the idle card). The plan must
 * never be BELOW a measured peak (that is an out-of-memory), and not far above it.
 */
import { describe, expect, it } from 'vitest';
import { estimatePeakVramGiB, type OffloadFlags } from '@shared/model-library/offload-plan';
import { estimateSdMemory } from './memory-estimate';
import { sdMemoryInputForProfile } from './profile-memory-input';
import { SD_MODEL_CATALOG } from './model-registry';

const MIB = 1 / 1024;
const q4 = SD_MODEL_CATALOG.find((p) => p.id === 'moss-image-sft-q4');
if (!q4) throw new Error('moss-image-sft-q4 missing');
const input = sdMemoryInputForProfile(q4);
if (!input) throw new Error('moss-image-sft-q4 declares no sizes');
const budget = estimateSdMemory(input);

const NONE: OffloadFlags = { offloadToCpu: false, clipOnCpu: false, vaeOnCpu: false };

/** [flags, measured run peak in MiB] — internal/release-1.6/moss-image-measurements.md. */
const MEASURED: Array<[string, OffloadFlags, number]> = [
  ['everything on the GPU', NONE, 11_385],
  ['text encoder on the CPU', { ...NONE, clipOnCpu: true }, 6_618],
  ['text encoder on the CPU + tiled decode', { ...NONE, clipOnCpu: true, vaeTiling: true }, 4_139],
  ['weights offloaded', { offloadToCpu: true, clipOnCpu: false, vaeOnCpu: false }, 4_733],
];

describe('MOSS-Image memory plan vs the T4 measurement (T04)', () => {
  for (const [name, flags, measuredMiB] of MEASURED) {
    it(`${name}: the plan covers the measured peak with at most 1.25 GiB to spare`, () => {
      const planned = estimatePeakVramGiB(budget, flags);
      const measured = measuredMiB * MIB;
      expect(planned).toBeGreaterThanOrEqual(measured);
      expect(planned - measured).toBeLessThanOrEqual(1.25);
    });
  }
});
