import type { ModelDownloadStatus } from '../hooks/useImageLibrary';

/** Active downloads of a model list, keyed by model id. */
export type DownloadMap = Record<string, ModelDownloadStatus>;

/** The answer of a "download the missing companion files" IPC call. */
export interface CompanionFetchResult {
  success: boolean;
  error?: string;
}

export interface CompanionFetchDeps {
  /** True while a download already runs for this row (a second click does nothing). */
  isBusy: (modelId: string) => boolean;
  /** The IPC call: fetches only the files the installed model still misses. */
  download: (request: { modelId: string }) => Promise<CompanionFetchResult>;
  /** Reads the model list again: main does not rescan after this call. */
  refresh: () => Promise<void>;
  setDownloads: (update: (prev: DownloadMap) => DownloadMap) => void;
  /** The message under the row; null clears it. */
  setRowError: (modelId: string, message: string | null) => void;
}

export type CompanionFetchOutcome = 'skipped' | 'done' | 'failed';

export const COMPANION_FETCH_FALLBACK_ERROR = 'Download failed';

/** What the row shows from the click until the first progress event arrives. */
export function queuedCompanionFetch(): ModelDownloadStatus {
  return { progress: 0, speedBps: 0, etaSeconds: -1, status: 'queued', error: null };
}

/** A copy of the map without `key`. */
export function withoutKey<T>(map: Record<string, T>, key: string): Record<string, T> {
  const next = { ...map };
  delete next[key];
  return next;
}

/** A copy of the row errors with this row's message set, or removed for null. */
export function withRowError(
  errors: Record<string, string>,
  modelId: string,
  message: string | null,
): Record<string, string> {
  return message === null ? withoutKey(errors, modelId) : { ...errors, [modelId]: message };
}

/** The message of a refused call, or null when it succeeded. */
export function companionFetchError(result: CompanionFetchResult): string | null {
  if (result.success) return null;
  return result.error || COMPANION_FETCH_FALLBACK_ERROR;
}

function messageOf(thrown: unknown): string {
  return thrown instanceof Error && thrown.message ? thrown.message : COMPANION_FETCH_FALLBACK_ERROR;
}

/**
 * One click on "Download files" of an installed model: fetch only its missing
 * companion files (a few-step LoRA, an encoder, a VAE). The row shows a
 * download from the click on; progress events fill it in from outside. The
 * list is read again after success, and a failure lands on the row itself.
 */
export async function fetchMissingCompanions(
  modelId: string,
  deps: CompanionFetchDeps,
): Promise<CompanionFetchOutcome> {
  if (deps.isBusy(modelId)) return 'skipped';

  deps.setRowError(modelId, null);
  deps.setDownloads((prev) => ({ ...prev, [modelId]: queuedCompanionFetch() }));

  let failure: string | null;
  try {
    failure = companionFetchError(await deps.download({ modelId }));
  } catch (thrown) {
    failure = messageOf(thrown);
  }
  // The last "completed" event may have been missed (a remount): clear the cell here too.
  deps.setDownloads((prev) => withoutKey(prev, modelId));

  if (failure === null) {
    try {
      await deps.refresh();
    } catch (thrown) {
      failure = messageOf(thrown);
    }
  }
  if (failure !== null) {
    deps.setRowError(modelId, failure);
    return 'failed';
  }
  return 'done';
}
