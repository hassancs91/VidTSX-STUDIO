import type { IpcMainInvokeEvent } from 'electron';
import type {
  SdVideoDownloadCompanionsRequest,
  SdVideoDownloadCompanionsResponse,
  SdVideoModelDownloadRequest,
  SdVideoModelDownloadResponse,
} from '../../shared/ipc/types';
import { downloadVideoModelCompanions, downloadVideoProfileModel } from '../services/sdvideo-download';

/**
 * One-click video profile download (model + missing companions). Progress
 * reaches the renderer through the global DOWNLOAD_PROGRESS broadcast
 * (metadata.type === 'sdvideo-model') — no per-category progress channel.
 * Generation is not an IPC of its own any more: the video engine's local
 * provider (video-init.ts) drives the sd-cli engine, so the Videos screen,
 * Studio, the agents and Flows all reach it through VIDEO_GENERATE.
 */
export async function handleSdVideoModelDownload(
  _event: IpcMainInvokeEvent,
  data: SdVideoModelDownloadRequest,
): Promise<SdVideoModelDownloadResponse> {
  try {
    await downloadVideoProfileModel(data.modelId);
    return { success: true };
  } catch (err) {
    return {
      success: false,
      error: err instanceof Error ? err.message : 'Download failed',
    };
  }
}

/**
 * "Download missing files" on an installed video model: only the companions
 * that are not on disk (a few-step LoRA added to the catalogue), never the
 * model file. Progress: the same global DOWNLOAD_PROGRESS broadcast, with the
 * same `metadata.type` and the model's id.
 */
export async function handleSdVideoDownloadCompanions(
  _event: IpcMainInvokeEvent,
  data: SdVideoDownloadCompanionsRequest,
): Promise<SdVideoDownloadCompanionsResponse> {
  try {
    await downloadVideoModelCompanions(data.modelId);
    return { success: true };
  } catch (err) {
    return {
      success: false,
      error: err instanceof Error ? err.message : 'Download failed',
    };
  }
}
