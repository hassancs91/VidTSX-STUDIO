// ─── Local SD Image Engine types ───
import type { AutoMemoryMove } from '@shared/model-library/auto-memory-moves';
import type { ContentSafetyBlockInfo } from '../../content-safety/types';

export interface SdImageStatusResponse {
  sdCliInstalled: boolean;
  sdCliVersion?: string;
  activeModelId: string | null;
}

export interface SdImageModelIpc {
  id: string;
  name: string;
  family: string;
  sizeLabel: string;
  sizeBytes: number;
  downloaded: boolean;
  defaults: {
    width: number;
    height: number;
    steps: number;
    cfgScale: number;
    sampler: string;
  };
  capabilities: {
    txt2img: boolean;
    img2img: boolean;
    reference: boolean;
  };
}

export interface SdImageModelsListResponse {
  models: SdImageModelIpc[];
}

export interface SdImageModelDownloadRequest {
  modelId: string;
}

export interface SdImageModelDownloadResponse {
  success: boolean;
  error?: string;
}

/** Fetch only the missing companion files for an already-installed model. */
export interface SdImageDownloadCompanionsRequest {
  modelId: string;
}

export interface SdImageDownloadCompanionsResponse {
  success: boolean;
  error?: string;
}

export interface SdImageModelDeleteRequest {
  modelId: string;
}

export interface SdImageModelDeleteResponse {
  success: boolean;
  error?: string;
}

export interface SdImageDownloadProgressEvent {
  modelId: string;
  percent: number;
  downloadedBytes: number;
  totalBytes: number;
}

/** The engine builds the app installs on Windows: CUDA 12 for NVIDIA cards, Vulkan for the rest. */
export type SdCliBuildIdIpc = 'cuda12' | 'vulkan';

export interface SdCliBuildInfoIpc {
  id: SdCliBuildIdIpc;
  label: string;
  /** Bytes an install of this build downloads. */
  downloadBytes: number;
}

export interface SdImageCliStatusResponse {
  installed: boolean;
  version?: string;
  path?: string;
  /** True while the in-app engine download/extract is running. */
  installing?: boolean;
  /** An in-app engine from an older release is on disk. `installed` is then false and an install replaces it. */
  outdated?: boolean;
  /** The build an install fetches on this machine when none is chosen by hand. */
  build?: SdCliBuildIdIpc;
  /** Bytes an install of `build` downloads. */
  downloadBytes?: number;
  /** The engine release the app installs. */
  releaseTag?: string;
  /** The build on disk, when the in-app engine is current. It can differ from `build`. */
  installedBuild?: SdCliBuildIdIpc;
  /** Every build with its download size, for a choice by hand. */
  builds?: SdCliBuildInfoIpc[];
}

/** Optional. `build` is a build chosen by hand; it also replaces a current engine of the other build. */
export interface SdImageCliInstallRequest {
  build?: SdCliBuildIdIpc;
}

/**
 * One-click sd-cli engine install (pinned upstream release → userData/sd-cli).
 * Resolves when the download + extraction finished; progress arrives through
 * the global DOWNLOAD_PROGRESS broadcast (metadata.type === 'sdcli-binary').
 * The CUDA build is two downloads in a row: id `sdcli-binary` (metadata.part '1'),
 * then id `sdcli-runtime` (metadata.part '2'); metadata.parts is the count and
 * metadata.build the build. A CUDA build that finds no CUDA device is replaced by
 * the Vulkan build inside the same install (one more `sdcli-binary` download).
 */
export interface SdImageCliInstallResponse {
  success: boolean;
  error?: string;
}

export interface SdImageSetActiveModelRequest {
  modelId: string;
}

export interface SdImageSetActiveModelResponse {
  success: boolean;
  error?: string;
}

export interface SdImageGenerateRequest {
  operation: 'txt2img' | 'img2img';
  prompt: string;
  negativePrompt?: string;
  width?: number;
  height?: number;
  steps?: number;
  cfgScale?: number;
  seed?: number;
  sampler?: string;
  sourceImagePath?: string;
  strength?: number;
  modelId?: string;
  outputFormat?: 'png' | 'jpeg';
  schedule?: string;
  offloadToCpu?: boolean;
  clipOnCpu?: boolean;
  vaeOnCpu?: boolean;
  threads?: number;
  vaePath?: string;
  loraPath?: string;
  loraMultiplier?: number;
  batchCount?: number;
}

export interface SdImageGenerateResponse {
  success: boolean;
  requestId?: string;
  error?: string;
  /** Set when Content Safety blocked the request (error carries the copy). */
  blocked?: ContentSafetyBlockInfo;
  /** Set when the preflight auto-enabled CPU offload because the model is over VRAM. */
  autoOffloadEnabled?: boolean;
  /**
   * The memory-saving moves the preflight switched on for this run (X48), in a
   * fixed order. Absent when it changed nothing; set whenever `autoOffloadEnabled` is.
   */
  autoMemoryMoves?: AutoMemoryMove[];
}

export interface SdImageGenerateProgressEvent {
  requestId: string;
  step: number;
  totalSteps: number;
  percent: number;
}

export interface SdImageGenerateCompleteEvent {
  requestId: string;
  result: {
    outputPath: string;
    imageBase64: string;
    width: number;
    height: number;
    seed: number;
    durationMs: number;
  };
}

export interface SdImageGenerateErrorEvent {
  requestId: string;
  /** Friendly, user-facing message. */
  error: string;
  /** Machine-readable failure category (e.g. 'corrupt-model', 'out-of-memory', 'content-safety'). */
  code?: string;
  /** Raw sd-cli output tail, for the expandable "Details" in the UI. */
  details?: string;
  /** Set when Content Safety blocked the result (error carries the copy). */
  blocked?: ContentSafetyBlockInfo;
}

export interface SdImageCancelRequest {
  requestId: string;
}

export interface SdImageCancelResponse {
  success: boolean;
}

export interface SdImageCancelAllResponse {
  success: boolean;
}

export interface SdImageQueueGetResponse {
  items: Array<{
    requestId: string;
    status: string;
    prompt: string;
  }>;
}

export interface SdImageSettingsGetResponse {
  activeModelId: string | null;
}

export interface SdImageSettingsSaveRequest {
  activeModelId?: string;
}

export interface SdImageSettingsSaveResponse {
  success: boolean;
  error?: string;
}
