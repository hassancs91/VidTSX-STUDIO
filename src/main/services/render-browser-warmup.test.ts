import { describe, expect, it, vi } from 'vitest';

vi.mock('@remotion/renderer', () => ({ ensureBrowser: vi.fn() }));
vi.mock('../../logging/log-engine', () => ({
  logEngine: { createLogger: () => ({ info: vi.fn(), warn: vi.fn(), error: vi.fn(), debug: vi.fn() }) },
}));

import { warmRenderBrowser, type EnsureBrowserFn } from './render-browser-warmup';

const BROWSER = 'C:\\app\\node_modules\\.remotion\\chrome-headless-shell\\win64\\chrome-headless-shell.exe';
const MB = 1024 * 1024;

function setup(ensure: EnsureBrowserFn) {
  const log = { info: vi.fn(), error: vi.fn() };
  let clock = 1_000;
  const now = () => {
    clock += 5_000;
    return clock;
  };
  return { log, run: () => warmRenderBrowser({ ensure, log, now }) };
}

/** A fake ensureBrowser that "downloads" through the given progress steps. */
function downloading(percents: number[]): EnsureBrowserFn {
  return async ({ onBrowserDownload }) => {
    const { onProgress } = onBrowserDownload();
    for (const p of percents) onProgress({ percent: p, downloadedBytes: p * 300 * MB, totalSizeInBytes: 300 * MB });
    return { type: 'local-puppeteer-browser', path: BROWSER };
  };
}

describe('warmRenderBrowser', () => {
  it('logs and downloads nothing when the browser is already there', async () => {
    const t = setup(async () => ({ type: 'local-puppeteer-browser', path: BROWSER }));
    await expect(t.run()).resolves.toBe('already-there');
    expect(t.log.info).toHaveBeenCalledTimes(1);
    expect(t.log.info).toHaveBeenCalledWith('Render browser ready', { path: BROWSER });
    expect(t.log.error).not.toHaveBeenCalled();
  });

  it('says ready, not downloading, when Remotion only asks for the version (2026-12-11)', async () => {
    // Remotion's ensureBrowser calls onBrowserDownload on every run, then finds the browser there.
    const t = setup(async ({ onBrowserDownload }) => {
      onBrowserDownload();
      return { type: 'local-puppeteer-browser', path: BROWSER };
    });
    await expect(t.run()).resolves.toBe('already-there');
    expect(t.log.info).toHaveBeenCalledTimes(1);
    expect(t.log.info).toHaveBeenCalledWith('Render browser ready', { path: BROWSER });
  });

  it('logs the start, progress in 10% steps and the end of a download', async () => {
    const t = setup(downloading([0, 0.03, 0.1, 0.15, 0.5, 0.97, 1]));
    await expect(t.run()).resolves.toBe('downloaded');
    const messages = t.log.info.mock.calls.map((c) => c[0]);
    expect(messages[0]).toBe('Downloading the render browser (first run, about 130 MB)');
    expect(messages.at(-1)).toBe('Render browser downloaded');
    const percents = t.log.info.mock.calls
      .filter((c) => c[0] === 'Render browser download')
      .map((c) => (c[1] as { percent: number }).percent);
    expect(percents).toEqual([0, 10, 50, 97, 100]);
    expect(t.log.info).toHaveBeenCalledWith('Render browser download', { percent: 50, downloadedMb: 150, totalMb: 300 });
    expect(t.log.info).toHaveBeenLastCalledWith('Render browser downloaded', { seconds: 5, path: BROWSER });
  });

  it('logs a failed download and does not throw', async () => {
    const t = setup(async () => {
      throw new Error('getaddrinfo ENOTFOUND storage.googleapis.com');
    });
    await expect(t.run()).resolves.toBe('failed');
    expect(t.log.error).toHaveBeenCalledWith(
      'Could not download the render browser; the first render will try again',
      expect.any(Error),
      { seconds: 5 },
    );
  });

  it('reports a failure when the browser is still missing afterwards', async () => {
    const t = setup(async () => ({ type: 'no-browser' }));
    await expect(t.run()).resolves.toBe('failed');
    expect(t.log.error).toHaveBeenCalledWith('The render browser is still missing after the download', undefined, {
      status: 'no-browser',
      seconds: 5,
    });
  });
});
