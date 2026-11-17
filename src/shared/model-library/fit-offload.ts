/**
 * The fit badge graded on the WHOLE run (E3, FIXLOG X-I1a).
 *
 * `evaluateFit` grades the main model file alone, so a Flux model whose file
 * fits the card read "Fits" although the run also loads a text encoder and a
 * VAE, and the generation path plans CPU offload for it. This takes that
 * verdict and the memory budget of the real run, asks the SAME planner the
 * generation path uses (`planOffload`), and reports what that plan will do.
 *
 * It only ever makes a verdict more careful: `ok` / `tight` become `offload`
 * when the plan takes a stage off the GPU. A tiled decode alone stays as it was
 * (the model is still wholly on the GPU), and `offload`, `low-ram`, `wont-fit`
 * keep their own wording. Every graded verdict carries the plan in `run`.
 *
 * Display only: the generation guard must keep reading the ungraded verdict,
 * or an `offload` badge would switch its own flags on over the planner's.
 */
import type { FitResult, FitRunPlan } from './fit';
import {
  DEFAULT_OFFLOAD_LADDER,
  estimatePeakVramGiB,
  planOffload,
  type MemoryBudget,
  type OffloadFlags,
} from './offload-plan';

function round1(n: number): number {
  return Math.round(n * 10) / 10;
}

/** "a", "a and b", "a, b and c". */
function joinParts(parts: string[]): string {
  if (parts.length <= 1) return parts[0] ?? '';
  return `${parts.slice(0, -1).join(', ')} and ${parts[parts.length - 1]}`;
}

/** The stages the plan takes off the GPU, in words. */
function movedOffGpu(run: FitRunPlan): string {
  const parts: string[] = [];
  if (run.textEncoderOnCpu) parts.push('the text encoder on the CPU');
  if (run.vaeOnCpu) parts.push('the image decode on the CPU');
  if (run.weightsInRam) parts.push('the model weights kept in system memory');
  return joinParts(parts);
}

/**
 * Grade `base` (the main-file verdict) against the plan of the whole run.
 *
 * @param base   verdict of `evaluateFit` for the model.
 * @param budget per-stage memory of the run (`estimateSdMemory` for images).
 * @param vramGB detected VRAM; unknown returns `base` untouched.
 * @param ladder the flag ladder the generation path uses for this kind of run.
 */
export function gradeFitWithOffloadPlan(
  base: FitResult,
  budget: MemoryBudget,
  vramGB: number | null | undefined,
  ladder: readonly OffloadFlags[] = DEFAULT_OFFLOAD_LADDER,
): FitResult {
  const plan = planOffload(budget, vramGB, ladder);
  if (plan.level === 'unknown' || vramGB === null || vramGB === undefined) return base;

  const everythingOnGpu = ladder[0] ?? DEFAULT_OFFLOAD_LADDER[0];
  const run: FitRunPlan = {
    fullVramGB: round1(estimatePeakVramGiB(budget, everythingOnGpu)),
    plannedVramGB: plan.peakVramGiB,
    fits: plan.level === 'fits',
    textEncoderOnCpu: plan.flags.clipOnCpu,
    vaeOnCpu: plan.flags.vaeOnCpu,
    weightsInRam: plan.flags.offloadToCpu,
    tiledDecode: Boolean(plan.flags.vaeTiling),
  };

  const offGpu = run.textEncoderOnCpu || run.vaeOnCpu || run.weightsInRam;
  if (!offGpu || (base.level !== 'ok' && base.level !== 'tight')) return { ...base, run };

  const gpu = `${round1(vramGB)} GB`;
  const moved = movedOffGpu(run);
  const reason = run.fits
    ? `The whole run needs ~${run.fullVramGB} GB with its text encoder and VAE (your GPU: ${gpu}) — runs with ${moved} (slower).`
    : `The whole run needs ~${run.fullVramGB} GB (your GPU: ${gpu}); even with ${moved} it needs ~${run.plannedVramGB} GB — it may run out of GPU memory.`;

  return {
    ...base,
    level: 'offload',
    canOffload: true,
    reason,
    neededVramGB: Math.max(base.neededVramGB, run.fullVramGB),
    run,
  };
}
