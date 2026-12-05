/**
 * Hard memory floors (T04): a model family measured to need at least this much
 * GPU memory and system RAM is refused below them, instead of being offered a
 * CPU offload that cannot work. Pure: verdict + floor + hardware in, verdict out.
 *
 * Unknown hardware never refuses (the fit check's rule: never scare the user on
 * a guess); the engine then reports what it runs into.
 */
import type { FitHardware, FitResult } from './fit';

export interface HardFloor {
  /** Name the message uses ("MOSS-Image"). */
  label: string;
  minVramGB: number;
  minRamGB: number;
  /**
   * A card with at least this much memory runs with nothing moved off the GPU,
   * so the RAM floor (which exists for what lands in RAM) does not apply (T77).
   * Default: `minRamGB` (a card that big holds everything the RAM floor counts).
   */
  ramFloorWaivedAtVramGB?: number;
}

/**
 * Detected system memory may sit this far under a floor and still meet it: a
 * nominal 16 GB machine reports ~15.8 GiB, an 8 GB one ~7.8 (same slack as fit.ts).
 */
const RAM_SLACK_GB = 1;

/**
 * Graphics memory gets only a rounding slack (T77): a 6 GB card reports
 * 5.8-6.0, while a 5 GB card must not pass a measured 6 GB minimum.
 */
const VRAM_SLACK_GB = 0.25;

function round1(n: number): number {
  return Math.round(n * 10) / 10;
}

/** What the machine lacks, in words; empty when it meets the floor (or is unknown). */
export function missingForFloor(floor: HardFloor, hardware: FitHardware): string[] {
  const missing: string[] = [];
  const vram = hardware.vramGB ?? null;
  const ram = hardware.ramGB ?? null;
  if (vram !== null && vram > 0 && vram + VRAM_SLACK_GB < floor.minVramGB) {
    missing.push(`a graphics card with at least ${floor.minVramGB} GB of memory (yours has ${round1(vram)} GB)`);
  }
  const waivedAt = floor.ramFloorWaivedAtVramGB ?? floor.minRamGB;
  const ramFloorWaived = vram !== null && vram + VRAM_SLACK_GB >= waivedAt;
  if (!ramFloorWaived && ram !== null && ram > 0 && ram + RAM_SLACK_GB < floor.minRamGB) {
    missing.push(`at least ${floor.minRamGB} GB of system memory (this computer has ${round1(ram)} GB)`);
  }
  return missing;
}

/**
 * `fit` unchanged when the machine meets the floor; otherwise a `wont-fit`
 * verdict whose reason names everything that is missing.
 */
export function applyHardFloor(fit: FitResult, floor: HardFloor | null, hardware: FitHardware): FitResult {
  if (!floor) return fit;
  const missing = missingForFloor(floor, hardware);
  if (missing.length === 0) return fit;
  return {
    ...fit,
    level: 'wont-fit',
    canOffload: false,
    refused: true,
    reason: `${floor.label} can't run on this computer: it needs ${missing.join(' and ')}.`,
  };
}
