// ─── Local video models (Wan via sd-cli) IPC types ───
// The library view uses the generic MODELS_* channels (model-library.ts);
// only the one-click profile download is category-specific. Generation is
// the video engine's local provider (video.ts VIDEO_* channels).

export interface SdVideoModelDownloadRequest {
  modelId: string;
}

export interface SdVideoModelDownloadResponse {
  success: boolean;
  error?: string;
}

/** Fetch only the missing companion files (a few-step LoRA, an encoder, a VAE) for an already-installed model. */
export interface SdVideoDownloadCompanionsRequest {
  /** The installed row's id, which is its catalogue (profile) id. */
  modelId: string;
}

export interface SdVideoDownloadCompanionsResponse {
  success: boolean;
  error?: string;
}
