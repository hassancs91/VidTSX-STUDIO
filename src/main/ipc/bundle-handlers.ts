import type { IpcMainInvokeEvent, BrowserWindow } from 'electron';
import { bundleComposition, invalidateCache } from '../services/remotion-bundler';
import { IPC } from '../../shared/ipc/channels';
import { logEngine } from '../../logging/log-engine';
import { failWith } from '../../shared/errors';

const log = logEngine.createLogger('BundleIpc');
import type {
  BundleCreateRequest,
  BundleCreateResponse,
  BundleInvalidateRequest,
  BundleInvalidateResponse,
} from '../../shared/ipc/types';

export async function handleBundleCreate(
  event: IpcMainInvokeEvent,
  data: BundleCreateRequest
): Promise<BundleCreateResponse> {
  try {
    const result = await bundleComposition(data.filePath, { onProgress: (percent) => {
      // Send progress to renderer
      const webContents = event.sender;
      if (!webContents.isDestroyed()) {
        webContents.send(IPC.BUNDLE_PROGRESS, {
          filePath: data.filePath,
          percent,
        });
      }
    } });

    if (result.success) {
      return {
        success: true,
        serveUrl: result.serveUrl,
        compositions: result.compositions,
        cached: result.cached,
      };
    } else {
      log.warn('Bundle failed', { filePath: data.filePath, error: result.error });
      return {
        success: false,
        error: result.error ?? 'Could not prepare the video for rendering.',
      };
    }
  } catch (err) {
    return { success: false, error: failWith(log, err, 'Could not prepare the video for rendering.') };
  }
}

export async function handleBundleInvalidate(
  _event: IpcMainInvokeEvent,
  data: BundleInvalidateRequest
): Promise<BundleInvalidateResponse> {
  try {
    invalidateCache(data.filePath);
    return { success: true };
  } catch (err) {
    return { success: false, error: failWith(log, err, 'Could not clear the render cache.') };
  }
}
