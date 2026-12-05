/**
 * Image model VRAM/RAM preflight (hardening backlog A5).
 *
 * Bridges the electron-free core {@link evaluateFit} with the image adapter:
 * resolves each model's effective memory requirement (per-profile override →
 * family floor → size estimate) and grades it against the detected hardware.
 * Used both for the at-a-glance fit badge (scan) and to guard the generation
 * path (block "won't fit", auto-enable CPU offload when "over VRAM").
 *
 * Bug I1: the generation path also plans the offload flags from the files sd-cli
 * will really load (model + text encoders + VAE, fp8 counted as f16) and the
 * resolution's compute buffers, so e.g. Flux 1024² gets `--clip-on-cpu` (and
 * `--vae-on-cpu` on a 16 GB card) instead of running out of GPU memory.
 */
import { stat } from 'fs/promises';
import { evaluateFit, type FitRequirement, type FitResult } from '@shared/model-library/fit';
import { gradeFitWithOffloadPlan } from '@shared/model-library/fit-offload';
import { applyHardFloor, type HardFloor } from '@shared/model-library/fit-floor';
import { autoMemoryMoves, type AutoMemoryMove } from '@shared/model-library/auto-memory-moves';
import type { InstalledModel } from '@shared/model-library/types';
import { ModelLibraryError } from '@shared/model-library/types';
import type { ResolvedSdModel, SdGenerationRequest, SdModelFamily, SdModelMeta } from '../../local-image-engine/types';
import { imageLocalEngine } from '../../local-image-engine';
import {
  applySdOffloadPlan,
  sdMemoryInputFor,
  type OffloadedRequest,
} from '../../local-image-engine/offload-request';
import { estimateSdMemory } from '../../local-image-engine/memory-estimate';
import { sdMemoryInputForProfile } from '../../local-image-engine/profile-memory-input';
import { planLoras, withLoraTags } from '../../local-image-engine/lora-args';
import { getLastScan, scanImageLibrary } from './sdimage-library';
import { FAMILY_REQUIREMENTS } from '../../local-image-engine/family-requirements';
import { fitSizeBytes } from '../../local-image-engine/fit-size';
import { SD_MODEL_CATALOG, type SdModelProfile } from '../../local-image-engine/model-registry';
import { getPreflightHardware, type PreflightHardware } from './system-info';

/** Family-level VRAM floor (a per-profile `requirements.minVramGB` overrides it). */
function familyFloor(family: SdModelFamily): number | undefined {
  return FAMILY_REQUIREMENTS[family]?.minVramGB;
}

/**
 * The measured floor of a family that refuses below it (T04), or null. It
 * applies to catalogue models AND custom imports of that family: the engine
 * needs the same memory whatever the file came from.
 */
export function hardFloorFor(family: SdModelFamily): HardFloor | null {
  const req = FAMILY_REQUIREMENTS[family];
  if (!req?.hardFloorLabel) return null;
  return {
    label: req.hardFloorLabel,
    minVramGB: req.minVramGB,
    minRamGB: req.minRamGB,
    ...(req.ramFloorWaivedAtVramGB !== undefined ? { ramFloorWaivedAtVramGB: req.ramFloorWaivedAtVramGB } : {}),
  };
}

/**
 * Requirement for a catalog profile: per-profile override → family floor, plus
 * its size (with the text encoders for a family that counts them, T02).
 */
export function requirementForProfile(profile: SdModelProfile): FitRequirement {
  return {
    minVramGB: profile.requirements?.minVramGB ?? familyFloor(profile.meta.family),
    sizeBytes: fitSizeBytes(profile.sizeBytes, profile.meta),
  };
}

/**
 * Requirement for an installed model. Profile-origin models inherit the catalog
 * profile's floor; custom imports rely purely on the size estimate (no floor).
 */
export function requirementForInstalled(installed: InstalledModel<SdModelMeta>): FitRequirement {
  if (installed.origin === 'custom') {
    return { sizeBytes: fitSizeBytes(installed.sizeBytes, installed.meta) };
  }
  const profile = SD_MODEL_CATALOG.find((p) => p.id === installed.id);
  return {
    minVramGB: profile?.requirements?.minVramGB ?? familyFloor(installed.meta.family),
    sizeBytes: fitSizeBytes(installed.sizeBytes, installed.meta),
  };
}

/** Grade a requirement against a hardware snapshot (pure convenience). */
export function fitFor(requirement: FitRequirement, hardware: PreflightHardware): FitResult {
  return evaluateFit(requirement, { vramGB: hardware.vramGB, ramGB: hardware.ramGB });
}

/** Grade one installed model against the (cached) detected hardware. */
export async function evaluateInstalledFit(installed: InstalledModel<SdModelMeta>): Promise<FitResult> {
  const hardware = await getPreflightHardware();
  return applyHardFloor(fitFor(requirementForInstalled(installed), hardware), hardFloorFor(installed.meta.family), hardware);
}

/** The request a badge is graded on: the model's own default size, no user choice. */
const BADGE_REQUEST: SdGenerationRequest = { operation: 'txt2img', prompt: '' };

/**
 * The fit BADGE of an installed image model, graded on the whole run (X-I1a):
 * main file + text encoders + VAE on disk, at the model's default size, through
 * the planner the generation path uses, so badge and run agree. Display only:
 * the generation guard keeps {@link evaluateInstalledFit}, because a guard that
 * saw this verdict would switch an offload flag on itself and skip the planner.
 * What cannot be measured leaves the main-file verdict as it is.
 */
export async function installedImageFit(
  installed: InstalledModel<SdModelMeta>,
  hardware: PreflightHardware,
): Promise<FitResult> {
  const base = applyHardFloor(
    fitFor(requirementForInstalled(installed), hardware),
    hardFloorFor(installed.meta.family),
    hardware,
  );
  try {
    const resolved = imageLocalEngine.tryResolve(installed.id);
    if (!resolved) return base;
    const sizes = await fileSizesFor(resolved, BADGE_REQUEST);
    if (!sizes.get(resolved.modelFilePath)) return base;
    const input = sdMemoryInputFor(resolved, BADGE_REQUEST, (p) => sizes.get(p) ?? 0);
    return gradeFitWithOffloadPlan(base, estimateSdMemory(input), hardware.vramGB);
  } catch {
    return base;
  }
}

/**
 * The fit badge of a catalogue card (not installed): the same grading, from the
 * sizes the profile declares. A card with an undeclared size keeps the
 * main-file verdict.
 */
export function profileImageFit(profile: SdModelProfile, hardware: PreflightHardware): FitResult {
  const base = applyHardFloor(fitFor(requirementForProfile(profile), hardware), hardFloorFor(profile.meta.family), hardware);
  const input = sdMemoryInputForProfile(profile);
  return input ? gradeFitWithOffloadPlan(base, estimateSdMemory(input), hardware.vramGB) : base;
}

/** True when the request already opts into any CPU-offload flag. */
function hasOffloadFlag(request: SdGenerationRequest): boolean {
  return Boolean(request.offloadToCpu || request.clipOnCpu || request.vaeOnCpu || request.vaeTiling);
}

/** On-disk sizes of every file sd-cli will load for this model (0 when unreadable). */
async function fileSizesFor(resolved: ResolvedSdModel, request: SdGenerationRequest): Promise<Map<string, number>> {
  const { companionPaths } = resolved;
  const paths = [
    resolved.modelFilePath,
    companionPaths.clipL,
    companionPaths.t5xxl,
    companionPaths.llm,
    request.vaePath ?? companionPaths.vae,
  ].filter((p): p is string => Boolean(p));
  const sizes = new Map<string, number>();
  for (const filePath of paths) {
    try {
      sizes.set(filePath, (await stat(filePath)).size);
    } catch {
      sizes.set(filePath, 0);
    }
  }
  return sizes;
}

/**
 * Plan the offload flags for one request on the detected VRAM (I1). Exported so
 * other local image paths (and I2/I3's tuning) reuse the exact same decision.
 */
export async function planSdRequestOffload(
  modelId: string,
  request: SdGenerationRequest,
): Promise<OffloadedRequest | null> {
  const resolved = imageLocalEngine.tryResolve(modelId);
  if (!resolved) return null;
  const [sizes, hardware] = await Promise.all([fileSizesFor(resolved, request), getPreflightHardware()]);
  return applySdOffloadPlan(resolved, request, (p) => sizes.get(p) ?? 0, hardware.vramGB);
}

/**
 * A LoRA the engine cannot load (a second LoRA folder, a file name the prompt tag
 * cannot carry) is refused here, BEFORE the job is queued, so the caller gets the
 * reason as an error instead of a failed generation (E4).
 */
function assertLoraPlan(modelId: string, request: SdGenerationRequest): void {
  const resolved = imageLocalEngine.tryResolve(modelId);
  if (!resolved) return;
  const plan = planLoras(resolved.loras, request);
  if (plan) withLoraTags('', plan.uses);
}

/**
 * Generation-path preflight (backlog A5): block models too big for VRAM *and*
 * RAM with a friendly typed error; switch on the CPU-offload flags the VRAM plan
 * needs (I1) instead of letting sd-cli OOM; otherwise auto-enable offload for
 * over-VRAM models as before. Missing/unscanned models fall through to the
 * engine's own "not installed" handling.
 */
async function planGenerationRequest(
  request: SdGenerationRequest,
): Promise<{ request: SdGenerationRequest; autoOffloadEnabled: boolean }> {
  const modelId = request.modelId ?? imageLocalEngine.getActiveModelId();
  if (!modelId) return { request, autoOffloadEnabled: false };
  assertLoraPlan(modelId, request);

  const installed =
    getLastScan()?.installed.find((m) => m.id === modelId) ??
    (await scanImageLibrary()).installed.find((m) => m.id === modelId);
  if (!installed) return { request, autoOffloadEnabled: false };

  const fit = await evaluateInstalledFit(installed);
  if (fit.level === 'wont-fit') {
    throw new ModelLibraryError('insufficient-memory', fit.reason);
  }
  if (hasOffloadFlag(request)) return { request, autoOffloadEnabled: false };

  const planned = await planSdRequestOffload(modelId, request);
  if (planned?.applied) {
    return { request: planned.request, autoOffloadEnabled: true };
  }
  if (fit.level === 'offload') {
    return { request: { ...request, offloadToCpu: true }, autoOffloadEnabled: true };
  }
  return { request, autoOffloadEnabled: false };
}

export interface SdGenerationPreflight {
  request: SdGenerationRequest;
  autoOffloadEnabled: boolean;
  /** The memory-saving moves this preflight switched on (X48); empty when it changed nothing. */
  autoMemoryMoves: AutoMemoryMove[];
}

/**
 * The generation-path preflight, plus the NAMES of what it applied: the
 * difference between the request as asked and the request as planned.
 */
export async function applySdGenerationPreflight(request: SdGenerationRequest): Promise<SdGenerationPreflight> {
  const planned = await planGenerationRequest(request);
  return { ...planned, autoMemoryMoves: autoMemoryMoves(request, planned.request) };
}
