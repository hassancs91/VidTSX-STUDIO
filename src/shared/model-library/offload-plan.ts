/**
 * Pure VRAM offload planner (bug I1; category-agnostic, electron-free).
 *
 * stable-diffusion.cpp keeps every model part resident in VRAM unless told
 * otherwise, and a run peaks at "resident weights + the largest compute buffer
 * of a stage that runs on the GPU". The planner walks a ladder of offload flag
 * sets (cheapest slowdown first) and picks the first whose estimated peak fits
 * the detected VRAM, so a model whose weights + encoders + decode buffer exceed
 * the card gets `--clip-on-cpu` / `--vae-on-cpu` / `--offload-to-cpu` by itself
 * instead of failing with "Ran out of GPU memory".
 *
 * Sizes are GiB (sd.cpp's "MB" are MiB; detected VRAM is MiB / 1024).
 */

/** One sd.cpp stage: its weights and the largest compute buffer it allocates. */
export interface StageMemory {
  weightsGiB: number;
  computeGiB: number;
  /**
   * Compute buffer when the stage runs in tiles (`--vae-tiling`, VAE only).
   * Absent = no tiled figure for this model, so tiling is never chosen for it.
   */
  tiledComputeGiB?: number;
}

/** Memory a generation needs, split by the stages the offload flags move. */
export interface MemoryBudget {
  /** Text encoders (conditioning) — moved by `--clip-on-cpu`. */
  textEncoders: StageMemory;
  /** Diffusion model (sampling) — only `--offload-to-cpu` moves its weights. */
  diffusion: StageMemory;
  /** VAE (decode / img2img encode) — moved by `--vae-on-cpu`. */
  vae: StageMemory;
}

export interface OffloadFlags {
  offloadToCpu: boolean;
  clipOnCpu: boolean;
  vaeOnCpu: boolean;
  /** `--vae-tiling`: the VAE stays on the GPU but decodes/encodes in tiles (I3/I2). */
  vaeTiling?: boolean;
}

/**
 * Flag sets in the order they are tried: cheapest slowdown first. Measured on
 * Flux 1024² (T4): CLIP on the CPU costs ~1 min, the VAE decode on the CPU
 * ~5 min, so CLIP goes first. VAE tiling keeps the decode on the GPU (seconds)
 * and goes before both; a budget without a tiled VAE figure gains nothing from
 * a tiling step, so the ladder skips past it (Flux keeps I1's plan). Callers
 * may pass their own ladder to {@link planOffload}.
 */
export const DEFAULT_OFFLOAD_LADDER: readonly OffloadFlags[] = [
  { offloadToCpu: false, clipOnCpu: false, vaeOnCpu: false },
  { offloadToCpu: false, clipOnCpu: false, vaeOnCpu: false, vaeTiling: true },
  { offloadToCpu: false, clipOnCpu: true, vaeOnCpu: false },
  { offloadToCpu: false, clipOnCpu: true, vaeOnCpu: false, vaeTiling: true },
  { offloadToCpu: false, clipOnCpu: false, vaeOnCpu: true },
  { offloadToCpu: false, clipOnCpu: true, vaeOnCpu: true },
  { offloadToCpu: true, clipOnCpu: true, vaeOnCpu: true },
];

/** VRAM kept free for the Vulkan/CUDA context, the desktop and fragmentation. */
export const VRAM_RESERVE_GIB = 0.75;

/**
 * `fits` = a ladder step fits; `over` = none fits (the last step is the best
 * try); `unknown` = VRAM couldn't be detected (no flags, never guess).
 */
export type OffloadPlanLevel = 'fits' | 'over' | 'unknown';

export interface OffloadPlan {
  level: OffloadPlanLevel;
  flags: OffloadFlags;
  /** Estimated VRAM peak with `flags`, GiB (1 dp). */
  peakVramGiB: number;
  /** VRAM the plan was graded against (detected minus the reserve), GiB. */
  usableVramGiB: number | null;
}

function round1(n: number): number {
  return Math.round(n * 10) / 10;
}

/** Estimated VRAM peak of a run with the given flags. */
export function estimatePeakVramGiB(budget: MemoryBudget, flags: OffloadFlags): number {
  const gpuStages: StageMemory[] = [budget.diffusion];
  if (!flags.clipOnCpu) gpuStages.push(budget.textEncoders);
  if (!flags.vaeOnCpu) {
    const tiled = flags.vaeTiling ? budget.vae.tiledComputeGiB : undefined;
    gpuStages.push(tiled === undefined ? budget.vae : { ...budget.vae, computeGiB: tiled });
  }

  if (flags.offloadToCpu) {
    // Weights live in RAM; each stage's weights visit VRAM while it runs.
    return Math.max(...gpuStages.map((s) => s.weightsGiB + s.computeGiB));
  }
  const resident = gpuStages.reduce((sum, s) => sum + s.weightsGiB, 0);
  const compute = Math.max(...gpuStages.map((s) => s.computeGiB));
  return resident + compute;
}

/**
 * Pick the cheapest flag set whose estimated peak fits `vramGiB` minus the
 * reserve. Unknown VRAM → no flags (level `unknown`).
 */
export function planOffload(
  budget: MemoryBudget,
  vramGiB: number | null | undefined,
  ladder: readonly OffloadFlags[] = DEFAULT_OFFLOAD_LADDER,
): OffloadPlan {
  const none = ladder[0] ?? DEFAULT_OFFLOAD_LADDER[0];
  if (vramGiB === null || vramGiB === undefined || vramGiB <= 0) {
    return {
      level: 'unknown',
      flags: { ...none },
      peakVramGiB: round1(estimatePeakVramGiB(budget, none)),
      usableVramGiB: null,
    };
  }
  const usable = vramGiB - VRAM_RESERVE_GIB;
  for (const flags of ladder) {
    const peak = estimatePeakVramGiB(budget, flags);
    if (peak <= usable) {
      return { level: 'fits', flags: { ...flags }, peakVramGiB: round1(peak), usableVramGiB: round1(usable) };
    }
  }
  const last = ladder[ladder.length - 1] ?? none;
  return {
    level: 'over',
    flags: { ...last },
    peakVramGiB: round1(estimatePeakVramGiB(budget, last)),
    usableVramGiB: round1(usable),
  };
}

/** True when the plan turns on at least one offload flag. */
export function planHasOffload(plan: OffloadPlan): boolean {
  return plan.flags.offloadToCpu || plan.flags.clipOnCpu || plan.flags.vaeOnCpu || Boolean(plan.flags.vaeTiling);
}
