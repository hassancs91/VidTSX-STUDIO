// Gets Remotion's render browser (Chrome Headless Shell: a 130 MB download, 300 MB on disk) in the
// background when the app starts, so the first render never waits on it.
//
// Remotion downloads that browser lazily, inside the first render's
// getCompositions, and says nothing while it does: the job sat at "rendering
// 100%" for 3 to 9 minutes with no log line (found 2026-12-11 through the door).
// It keeps the browser in `<first folder with a package.json above cwd>/
// node_modules/.remotion`, so in dev every `pnpm install` drops it again.
//
// Remotion runs every ensureBrowser call, its own included, one after another in
// one chain, so a render sent while this download runs waits for it instead of
// starting a second one. This never throws: a failed download is logged, and
// the first render tries again the way it always did.
//
// Remotion's public ensureBrowser calls onBrowserDownload on every run, the
// browser already there included (it asks which version to want), and only
// downloads when that one is missing. So the download has started at its
// first progress report, not at onBrowserDownload.

import { ensureBrowser } from '@remotion/renderer';
import { logEngine } from '../../logging/log-engine';
import type { ModuleLogger } from '../../logging/log-types';

export type WarmupResult = 'already-there' | 'downloaded' | 'failed';

/** Progress Remotion reports while it downloads the browser. */
interface DownloadProgress {
  percent: number;
  downloadedBytes: number;
  totalSizeInBytes: number;
}

/** The part of Remotion's ensureBrowser this service uses. */
export type EnsureBrowserFn = (options: {
  logLevel: 'error';
  onBrowserDownload: () => { version: null; onProgress: (p: DownloadProgress) => void };
}) => Promise<{ type: string; path?: string }>;

export interface WarmupDeps {
  ensure: EnsureBrowserFn;
  log: Pick<ModuleLogger, 'info' | 'error'>;
  now: () => number;
}

/** Log progress at most once per this many percent. */
const PROGRESS_STEP = 10;

const toMb = (bytes: number): number => Math.round(bytes / 1024 / 1024);

export async function warmRenderBrowser(deps: WarmupDeps): Promise<WarmupResult> {
  const started = deps.now();
  let downloading = false;
  let lastLogged = -PROGRESS_STEP;
  try {
    const status = await deps.ensure({
      logLevel: 'error',
      onBrowserDownload: () => ({
        version: null,
        onProgress: (p) => {
          if (!downloading) {
            downloading = true;
            deps.log.info('Downloading the render browser (first run, about 130 MB)');
          }
          const percent = Math.floor(p.percent * 100);
          if (percent < lastLogged + PROGRESS_STEP && percent < 100) return;
          lastLogged = percent;
          deps.log.info('Render browser download', {
            percent,
            downloadedMb: toMb(p.downloadedBytes),
            totalMb: toMb(p.totalSizeInBytes),
          });
        },
      }),
    });
    const seconds = Math.round((deps.now() - started) / 1000);
    if (status.type !== 'local-puppeteer-browser' && status.type !== 'user-defined-path') {
      deps.log.error('The render browser is still missing after the download', undefined, { status: status.type, seconds });
      return 'failed';
    }
    if (downloading) {
      deps.log.info('Render browser downloaded', { seconds, path: status.path });
      return 'downloaded';
    }
    deps.log.info('Render browser ready', { path: status.path });
    return 'already-there';
  } catch (err) {
    deps.log.error('Could not download the render browser; the first render will try again', err, {
      seconds: Math.round((deps.now() - started) / 1000),
    });
    return 'failed';
  }
}

/** Startup entry: the real Remotion call and the app's log. */
export function warmRenderBrowserAtLaunch(): Promise<WarmupResult> {
  return warmRenderBrowser({
    ensure: ensureBrowser,
    log: logEngine.createLogger('RenderBrowser'),
    now: Date.now,
  });
}
