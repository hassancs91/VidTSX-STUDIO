import { ModelLibraryError } from '@shared/model-library/types';
import { planHasOffload } from '@shared/model-library/offload-plan';
import type { VideoGenerationRequest } from '../../local-video-engine/types';
import { planVideoOffload } from '../../local-video-engine/video-memory-estimate';
import { getLastVideoScan, scanVideoLibrary, videoProfileById } from './sdvideo-library';
import { fitFor } from './sdimage-preflight';
import { getPreflightHardware } from './system-info';
import { logEngine } from '../../logging/log-engine';

const log = logEngine.createLogger('SdVideoPreflight');

/** True when the caller already chose a placement — the plan leaves it alone. */
function hasOwnPlacement(request: VideoGenerationRequest): boolean {
  return (
    request.offloadToCpu !== undefined ||
    request.clipOnCpu !== undefined ||
    request.vaeOnCpu !== undefined ||
    request.vaeTiling !== undefined
  );
}

/**
 * VRAM / RAM preflight for a local video generation, injected into the
 * LocalSdVideoProvider (the image provider's `prepare` precedent, so the
 * provider stays free of main-process imports). Mirrors the image rule (A5):
 * a model that fits neither VRAM nor RAM is refused with a typed error; one
 * that is over VRAM runs with CPU offload turned on instead of letting sd-cli
 * run out of memory. Then the clip's memory plan (V1): a calibrated family
 * (Wan) whose decode won't fit gets `--vae-tiling` (and, if still over, the
 * text encoder on the CPU and the weights offloaded) BEFORE the run, instead
 * of sampling for many minutes and running out of memory in the decode.
 * Unscanned or unknown models fall through to the engine's own handling.
 */
export async function applySdVideoPreflight(request: VideoGenerationRequest): Promise<VideoGenerationRequest> {
  const installed =
    getLastVideoScan()?.installed.find((m) => m.id === request.modelId) ??
    (await scanVideoLibrary()).installed.find((m) => m.id === request.modelId);
  if (!installed) return request;

  const profile = videoProfileById(installed.id);
  const hardware = await getPreflightHardware();
  const fit = fitFor({ minVramGB: profile?.requirements?.minVramGB, sizeBytes: installed.sizeBytes }, hardware);
  if (fit.level === 'wont-fit') {
    throw new ModelLibraryError('insufficient-memory', fit.reason);
  }
  if (hasOwnPlacement(request)) return request;

  const { defaults, family } = installed.meta;
  const plan = planVideoOffload(
    {
      family,
      modelSizeBytes: installed.sizeBytes,
      width: request.width ?? defaults.width,
      height: request.height ?? defaults.height,
      frames: request.frames ?? defaults.frames,
    },
    hardware.vramGB,
  );
  let planned: VideoGenerationRequest = request;
  if (plan && planHasOffload(plan)) {
    const { offloadToCpu, clipOnCpu, vaeTiling } = plan.flags;
    planned = {
      ...request,
      ...(offloadToCpu ? { offloadToCpu } : {}),
      ...(clipOnCpu ? { clipOnCpu } : {}),
      ...(vaeTiling ? { vaeTiling } : {}),
    };
    log.info('Video memory plan applied', { modelId: request.modelId, level: plan.level, flags: plan.flags, peakVramGiB: plan.peakVramGiB });
  }
  // The coarse model-file rule only for uncalibrated families (LTX, LingBot):
  // a Wan plan already counts the weights, and the Wan minVramGB is sized for
  // the 5 s default clip, so it must not force offload on a short clip that fits.
  if (!plan && fit.level === 'offload' && planned.offloadToCpu === undefined) {
    log.info('CPU offload auto-enabled (model larger than VRAM)', { modelId: request.modelId });
    planned = { ...planned, offloadToCpu: true };
  }
  return planned;
}
