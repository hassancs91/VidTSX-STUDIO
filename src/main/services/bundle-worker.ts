import { bundle } from '@remotion/bundler';
import type { BundleConfine } from './bundle-confine';
import { makeWebpackOverride } from './bundle-webpack-override';

/**
 * Utility-process entry: runs @remotion/bundler's webpack compile off the main
 * process. Webpack is CPU-bound JS and bundle() also calls process.chdir —
 * in the main process both stall the event loop, which freezes every window
 * (the render-start "whole UI locks for seconds" papercut). worker_threads
 * can't host it either: process.chdir throws inside a worker thread.
 *
 * Spawned by remotion-bundler.ts via utilityProcess.fork; env is inherited, so
 * the packaged-build ESBUILD_BINARY_PATH set by the index.js banner carries
 * over.
 */

export interface BundleWorkerRequest {
  entryPoint: string;
  outDir: string;
  /** Must be a real OS directory — webpack chdirs into it, and chdir does NOT
   *  go through Electron's asar shim (project root in dev, resources/ packaged). */
  rootDir: string;
  /** app.getAppPath() — node_modules and app-source aliases resolve from here
   *  (project root in dev; asar root packaged, readable via the asar shim). */
  appPath: string;
  /** Remotion's publicPath: the URL path the bundle is served under
   *  (`/bundles/<id>/`), baked into index.html and staticFile(). */
  publicPath: string;
  /** Door source (T122): the bundle may read only these files and the app's packages. */
  confine?: BundleConfine;
}

export type BundleWorkerReply =
  | { type: 'progress'; percent: number }
  | { type: 'done'; bundlePath: string }
  | { type: 'error'; message: string };

const port = process.parentPort;

function reply(message: BundleWorkerReply): void {
  port.postMessage(message);
}

async function run(request: BundleWorkerRequest): Promise<void> {
  try {
    const bundlePath = await bundle({
      entryPoint: request.entryPoint,
      outDir: request.outDir,
      rootDir: request.rootDir,
      publicPath: request.publicPath,
      // No persistent webpack cache (TSX_BUILDER_DESIGN.md P2 part 5): its key
      // includes the entry path and every entry is new (the wrapper is named by
      // its content hash), so it wrote ~164 MB per piece that nothing read back
      // (measured: cold with the cache 5.1 s, without 3.0 s, an identical
      // re-bundle 0.8 s), into node_modules/.cache in dev and into the install
      // folder (`<resources>/.cache`) in a packaged app.
      enableCaching: false,
      webpackOverride: makeWebpackOverride({ appPath: request.appPath, confine: request.confine }),
      onProgress: (percent) => reply({ type: 'progress', percent }),
    });
    reply({ type: 'done', bundlePath });
  } catch (err) {
    reply({
      type: 'error',
      message: err instanceof Error ? err.message : String(err),
    });
  }
}

port.on('message', (event) => {
  void run(event.data as BundleWorkerRequest);
});
