/**
 * Turn a resolved model + request into the request sd-cli should run with:
 * the offload flags the VRAM plan needs are switched on (bug I1). Pure — file
 * sizes come in through `sizeOf`, the detected VRAM as a number — so the main
 * preflight and the unit tests share exactly the same decision.
 */
import {
  planHasOffload,
  planOffload,
  type OffloadFlags,
  type OffloadPlan,
} from '@shared/model-library/offload-plan';
import { estimateSdMemory, type SdMemoryInput } from './memory-estimate';
import type { CompanionRequirement, ResolvedSdModel, SdGenerationRequest } from './types';

/** Last path segment, for the fp8 file-name rule (works for \ and / paths). */
function baseName(filePath: string): string {
  const parts = filePath.split(/[\\/]/);
  return parts[parts.length - 1] ?? filePath;
}

/** Build the planner input from the files sd-cli will actually load. */
export function sdMemoryInputFor(
  resolved: ResolvedSdModel,
  request: SdGenerationRequest,
  sizeOf: (filePath: string) => number,
): SdMemoryInput {
  const { companionPaths } = resolved;
  const entries: Array<[CompanionRequirement['kind'], string | undefined]> = [
    ['clip_l', companionPaths.clipL],
    ['t5xxl', companionPaths.t5xxl],
    ['llm', companionPaths.llm],
    ['vae', request.vaePath ?? companionPaths.vae],
  ];
  const companions: SdMemoryInput['companions'] = [];
  for (const [kind, filePath] of entries) {
    if (filePath) companions.push({ kind, fileName: baseName(filePath), sizeBytes: sizeOf(filePath) });
  }
  return {
    family: resolved.family,
    allInOne: resolved.allInOne,
    model: { fileName: baseName(resolved.modelFilePath), sizeBytes: sizeOf(resolved.modelFilePath) },
    companions,
    width: request.width ?? resolved.defaults.width,
    height: request.height ?? resolved.defaults.height,
  };
}

/** Only the flags that are on, so a plan never writes `false` over the request. */
function enabledFlags(flags: OffloadFlags): Partial<OffloadFlags> {
  const out: Partial<OffloadFlags> = {};
  if (flags.offloadToCpu) out.offloadToCpu = true;
  if (flags.clipOnCpu) out.clipOnCpu = true;
  if (flags.vaeOnCpu) out.vaeOnCpu = true;
  if (flags.vaeTiling) out.vaeTiling = true;
  return out;
}

export interface OffloadedRequest {
  request: SdGenerationRequest;
  plan: OffloadPlan;
  /** True when this call switched at least one offload flag on. */
  applied: boolean;
}

/**
 * Plan the run against `vramGiB` and switch on the flags the plan needs.
 * A request that already sets any offload flag is the user's choice and is
 * returned unchanged; unknown VRAM adds nothing (never guess).
 */
export function applySdOffloadPlan(
  resolved: ResolvedSdModel,
  request: SdGenerationRequest,
  sizeOf: (filePath: string) => number,
  vramGiB: number | null | undefined,
): OffloadedRequest {
  const plan = planOffload(estimateSdMemory(sdMemoryInputFor(resolved, request, sizeOf)), vramGiB);
  const userChose = Boolean(request.offloadToCpu || request.clipOnCpu || request.vaeOnCpu || request.vaeTiling);
  if (userChose || plan.level === 'unknown' || !planHasOffload(plan)) {
    return { request, plan, applied: false };
  }
  return { request: { ...request, ...enabledFlags(plan.flags) }, plan, applied: true };
}
