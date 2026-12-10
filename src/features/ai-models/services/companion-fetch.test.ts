import { describe, expect, it, vi } from 'vitest';
import {
  COMPANION_FETCH_FALLBACK_ERROR,
  companionFetchError,
  fetchMissingCompanions,
  queuedCompanionFetch,
  withRowError,
  withoutKey,
  type CompanionFetchDeps,
  type CompanionFetchResult,
  type DownloadMap,
} from './companion-fetch';

const MODEL = 'wan21-t2v-1.3b-q4';

interface HarnessOptions {
  downloads?: DownloadMap;
  rowErrors?: Record<string, string>;
  refreshFails?: Error;
}

/** Plain stand-ins for the hook's state setters, the IPC call and the rescan. */
function harness(answer: CompanionFetchResult | Error | string, options: HarnessOptions = {}) {
  let downloads: DownloadMap = options.downloads ?? {};
  let rowErrors: Record<string, string> = options.rowErrors ?? {};
  const order: string[] = [];
  const duringCall: { downloads: DownloadMap; rowErrors: Record<string, string> }[] = [];

  const download = vi.fn(async (_request: { modelId: string }): Promise<CompanionFetchResult> => {
    order.push('download');
    duringCall.push({ downloads, rowErrors });
    if (typeof answer === 'string' || answer instanceof Error) throw answer;
    return answer;
  });
  const refresh = vi.fn(async () => {
    order.push('refresh');
    if (options.refreshFails) throw options.refreshFails;
  });

  const deps: CompanionFetchDeps = {
    isBusy: (id) => downloads[id] !== undefined,
    download,
    refresh,
    setDownloads: (update) => {
      downloads = update(downloads);
    },
    setRowError: (id, message) => {
      rowErrors = withRowError(rowErrors, id, message);
    },
  };

  return { deps, download, refresh, order, duringCall, downloads: () => downloads, rowErrors: () => rowErrors };
}

describe('fetchMissingCompanions', () => {
  it('asks main for the missing files of exactly this installed model', async () => {
    const h = harness({ success: true });
    await fetchMissingCompanions(MODEL, h.deps);
    expect(h.download).toHaveBeenCalledTimes(1);
    expect(h.download).toHaveBeenCalledWith({ modelId: MODEL });
  });

  it('shows the row as a queued download while the call runs', async () => {
    const h = harness({ success: true });
    await fetchMissingCompanions(MODEL, h.deps);
    expect(h.duringCall[0].downloads[MODEL]).toEqual(queuedCompanionFetch());
  });

  it('after success: the progress cell is gone, the list is read again, no error on the row', async () => {
    const h = harness({ success: true });
    const outcome = await fetchMissingCompanions(MODEL, h.deps);
    expect(outcome).toBe('done');
    expect(h.downloads()).toEqual({});
    expect(h.order).toEqual(['download', 'refresh']);
    expect(h.refresh).toHaveBeenCalledTimes(1);
    expect(h.rowErrors()).toEqual({});
  });

  it('on a refused download: the error is on that row, and the list is not read again', async () => {
    const h = harness({ success: false, error: 'No internet connection' });
    const outcome = await fetchMissingCompanions(MODEL, h.deps);
    expect(outcome).toBe('failed');
    expect(h.rowErrors()).toEqual({ [MODEL]: 'No internet connection' });
    expect(h.downloads()).toEqual({});
    expect(h.refresh).not.toHaveBeenCalled();
  });

  it('uses a plain message when main gives no error text', async () => {
    const h = harness({ success: false });
    await fetchMissingCompanions(MODEL, h.deps);
    expect(h.rowErrors()).toEqual({ [MODEL]: COMPANION_FETCH_FALLBACK_ERROR });
  });

  it('a call that throws ends as an error on the row, never as a stuck progress cell', async () => {
    const thrown = harness(new Error('IPC channel closed'));
    expect(await fetchMissingCompanions(MODEL, thrown.deps)).toBe('failed');
    expect(thrown.rowErrors()).toEqual({ [MODEL]: 'IPC channel closed' });
    expect(thrown.downloads()).toEqual({});

    const notAnError = harness('boom');
    await fetchMissingCompanions(MODEL, notAnError.deps);
    expect(notAnError.rowErrors()).toEqual({ [MODEL]: COMPANION_FETCH_FALLBACK_ERROR });
  });

  it('does nothing while a download already runs for that row', async () => {
    const running = { ...queuedCompanionFetch(), status: 'downloading' as const, progress: 40 };
    const h = harness({ success: true }, { downloads: { [MODEL]: running }, rowErrors: { [MODEL]: 'earlier' } });
    const outcome = await fetchMissingCompanions(MODEL, h.deps);
    expect(outcome).toBe('skipped');
    expect(h.download).not.toHaveBeenCalled();
    expect(h.refresh).not.toHaveBeenCalled();
    expect(h.downloads()).toEqual({ [MODEL]: running });
    expect(h.rowErrors()).toEqual({ [MODEL]: 'earlier' });
  });

  it('a new try clears the earlier error of that row only', async () => {
    const h = harness({ success: true }, { rowErrors: { [MODEL]: 'earlier', other: 'stays' } });
    await fetchMissingCompanions(MODEL, h.deps);
    expect(h.duringCall[0].rowErrors).toEqual({ other: 'stays' });
    expect(h.rowErrors()).toEqual({ other: 'stays' });
  });

  it('leaves the downloads of other rows alone', async () => {
    const other = { ...queuedCompanionFetch(), status: 'downloading' as const, progress: 12 };
    const h = harness({ success: false, error: 'x' }, { downloads: { other } });
    await fetchMissingCompanions(MODEL, h.deps);
    expect(h.downloads()).toEqual({ other });
  });

  it('a list that cannot be read after the download shows its message, with the progress cell gone', async () => {
    const h = harness({ success: true }, { refreshFails: new Error('Scan failed') });
    expect(await fetchMissingCompanions(MODEL, h.deps)).toBe('failed');
    expect(h.downloads()).toEqual({});
    expect(h.rowErrors()).toEqual({ [MODEL]: 'Scan failed' });
  });
});

describe('companion-fetch helpers', () => {
  it('queuedCompanionFetch is a fresh queued status at 0 %', () => {
    expect(queuedCompanionFetch()).toEqual({ progress: 0, speedBps: 0, etaSeconds: -1, status: 'queued', error: null });
    expect(queuedCompanionFetch()).not.toBe(queuedCompanionFetch());
  });

  it('companionFetchError reads the answer of the call', () => {
    expect(companionFetchError({ success: true })).toBeNull();
    expect(companionFetchError({ success: true, error: 'ignored' })).toBeNull();
    expect(companionFetchError({ success: false, error: 'Disk full' })).toBe('Disk full');
    expect(companionFetchError({ success: false, error: '' })).toBe(COMPANION_FETCH_FALLBACK_ERROR);
  });

  it('withoutKey and withRowError return new maps and never change the old one', () => {
    const map = { a: 1, b: 2 };
    expect(withoutKey(map, 'a')).toEqual({ b: 2 });
    expect(map).toEqual({ a: 1, b: 2 });
    expect(withoutKey(map, 'missing')).toEqual(map);

    const errors = { a: 'old' };
    expect(withRowError(errors, 'b', 'new')).toEqual({ a: 'old', b: 'new' });
    expect(withRowError(errors, 'a', null)).toEqual({});
    expect(errors).toEqual({ a: 'old' });
  });
});
