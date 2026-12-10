/**
 * The sd-cli engine's status for the UI (the AI Models engine row, the Images and Videos panels):
 * what is on disk, and what an install would download on this machine.
 */
import type { SdImageCliStatusResponse } from '../../shared/ipc/types';
import { getGpuFacts } from './ai-runtime/gpu';
import type { GpuFacts } from './ai-runtime/preflight';
import { SDCLI_BUILDS, SDCLI_RELEASE_TAG, chooseSdCliBuild, sdCliBuildDownloadBytes } from './sdcli-builds';
import type { SdCliBuildId } from './sdcli-builds';
import { isSdCliInstalling } from './sdcli-install';
import { getSdCliBinaryPath, getSdCliEngineState, isSdCliInstalled, readSdCliMarker } from './sdimage-models';

/** The IPC status with the fields main-process callers rely on made required. */
export type SdCliStatus = SdImageCliStatusResponse & { build: SdCliBuildId; downloadBytes: number };

/** Never throws: a GPU query that fails reads as "no NVIDIA card". */
export async function getSdCliStatus(): Promise<SdCliStatus> {
  let gpu: GpuFacts | null = null;
  try {
    gpu = await getGpuFacts();
  } catch {
    gpu = null;
  }
  const { build } = chooseSdCliBuild(gpu);
  const state = getSdCliEngineState();
  const marker = state === 'current' ? readSdCliMarker() : null;

  return {
    installed: isSdCliInstalled(),
    path: getSdCliBinaryPath(),
    installing: isSdCliInstalling(),
    outdated: state === 'outdated',
    build,
    downloadBytes: sdCliBuildDownloadBytes(build),
    releaseTag: SDCLI_RELEASE_TAG,
    ...(marker ? { installedBuild: marker.build } : {}),
    builds: Object.values(SDCLI_BUILDS).map((b) => ({
      id: b.id,
      label: b.label,
      downloadBytes: sdCliBuildDownloadBytes(b.id),
    })),
  };
}
