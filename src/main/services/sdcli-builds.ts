/**
 * The pinned sd-cli (stable-diffusion.cpp) release and its Windows builds: pure data and pure
 * decisions, no I/O. The install flow that uses them lives in `sdcli-install.ts`.
 *
 * Two builds ship (internal/v2-models/PLAN.md, E1): CUDA 12 for NVIDIA cards (the engine zip plus
 * upstream's CUDA runtime zip, both extracted into the same folder) and Vulkan for everything else.
 *
 * Sizes and SHA-256 values are the asset `digest` / `size` fields of GitHub's releases API for
 * this tag (read 2026-11-17). The Vulkan zip was also downloaded and hashed; the two CUDA zips
 * were not (975 MB), so their values rest on the API alone.
 */
import type { GpuFacts } from './ai-runtime/preflight';

export const SDCLI_RELEASE_TAG = 'master-1106-532d2c1';

const RELEASE_BASE = `https://github.com/leejet/stable-diffusion.cpp/releases/download/${SDCLI_RELEASE_TAG}`;

export type SdCliBuildId = 'cuda12' | 'vulkan';

export interface SdCliAsset {
  /** Download task id. Both kinds carry `metadata.type = 'sdcli-binary'` for the renderer. */
  downloadId: string;
  fileName: string;
  url: string;
  sizeBytes: number;
  sha256: string;
}

export interface SdCliBuild {
  id: SdCliBuildId;
  label: string;
  /** In install order. Every zip is flat (no top folder) and is extracted into the same folder. */
  assets: readonly SdCliAsset[];
}

function asset(downloadId: string, fileName: string, sizeBytes: number, sha256: string): SdCliAsset {
  return { downloadId, fileName, url: `${RELEASE_BASE}/${fileName}`, sizeBytes, sha256 };
}

export const SDCLI_BUILDS: Readonly<Record<SdCliBuildId, SdCliBuild>> = {
  cuda12: {
    id: 'cuda12',
    label: 'CUDA 12',
    assets: [
      asset(
        'sdcli-binary',
        'sd-master-532d2c1-bin-win-cuda12-x64.zip',
        412_365_497,
        'b087219145a382cc1b1e826318289e1f672b9bb6965977734ef0deb85fe2d03a',
      ),
      // cublas64_12.dll, cublasLt64_12.dll, cudart64_12.dll: the engine's CUDA DLL loads them.
      asset(
        'sdcli-runtime',
        'cudart-sd-bin-win-cu12-x64.zip',
        563_452_046,
        'fe20366827d357c00797eebb58244dddab7fd9a348d70090c3871004c320f38d',
      ),
    ],
  },
  vulkan: {
    id: 'vulkan',
    label: 'Vulkan',
    assets: [
      asset(
        'sdcli-binary',
        'sd-master-532d2c1-bin-win-vulkan-x64.zip',
        30_312_081,
        '3e66222c87ca27074e1fd8ce79706eef17a8aaf39949906aa1bee7e060f22ecc',
      ),
    ],
  },
};

/** Bytes the user downloads for one build (the UI states it before the click). */
export function sdCliBuildDownloadBytes(build: SdCliBuildId): number {
  return SDCLI_BUILDS[build].assets.reduce((sum, a) => sum + a.sizeBytes, 0);
}

export interface SdCliBuildChoice {
  build: SdCliBuildId;
  reason: string;
}

/**
 * Pick the build for this machine. `gpu` comes from `getGpuFacts()`, which asks nvidia-smi, so a
 * named GPU means an NVIDIA card. `override` is a choice made by hand (a setting or a dev switch)
 * and always wins: it is the way back to Vulkan when the CUDA build does not start on a card.
 */
export function chooseSdCliBuild(gpu: GpuFacts | null, override?: SdCliBuildId | null): SdCliBuildChoice {
  if (override) {
    return { build: override, reason: `The ${SDCLI_BUILDS[override].label} build was chosen by hand.` };
  }
  if (gpu?.name) {
    return { build: 'cuda12', reason: `${gpu.name} is an NVIDIA card, so the CUDA build is used.` };
  }
  return { build: 'vulkan', reason: 'No NVIDIA card was found, so the Vulkan build is used (any GPU, or the CPU).' };
}

/** Written into the install folder after a finished install; an install without it is older than 2.0. */
export const SDCLI_MARKER_FILE = 'vidtsx-engine.json';

export interface SdCliInstallMarker {
  releaseTag: string;
  build: SdCliBuildId;
}

export function serializeSdCliMarker(build: SdCliBuildId): string {
  const marker: SdCliInstallMarker = { releaseTag: SDCLI_RELEASE_TAG, build };
  return JSON.stringify(marker, null, 2);
}

function isBuildId(value: unknown): value is SdCliBuildId {
  return value === 'cuda12' || value === 'vulkan';
}

/** The marker file's text → the marker, or null when the file is missing or not ours. */
export function parseSdCliMarker(text: string | null): SdCliInstallMarker | null {
  if (!text) return null;
  let parsed: unknown;
  try {
    parsed = JSON.parse(text);
  } catch {
    return null;
  }
  if (typeof parsed !== 'object' || parsed === null) return null;
  const { releaseTag, build } = parsed as Record<string, unknown>;
  if (typeof releaseTag !== 'string' || !releaseTag || !isBuildId(build)) return null;
  return { releaseTag, build };
}

export type SdCliEngineState = 'missing' | 'outdated' | 'current';

/**
 * State of the in-app install. An exe with no marker is an install from before 2.0 (master-778):
 * it must be replaced, because the runners send flags that build does not know.
 */
export function sdCliEngineState(exeExists: boolean, marker: SdCliInstallMarker | null): SdCliEngineState {
  if (!exeExists) return 'missing';
  return marker?.releaseTag === SDCLI_RELEASE_TAG ? 'current' : 'outdated';
}
