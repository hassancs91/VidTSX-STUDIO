// Closes a file-read hole inside Remotion's renderer (T127). Remotion shortens
// a repeated long media src to `same-as-<asset id>-<frame>` and hands any src
// starting with `same-as` to ffmpeg / its frame extractor AS A FILE PATH,
// unchecked and without calling onDownload. A page can report such a src
// itself (`same-as/../../Users/<name>/song.mp3`), which reads a file relative
// to the app's working folder. Remotion's own shortened srcs never hold a
// slash, a backslash or `..`, so any that does is refused, for every render.
//
// Remotion 4.0.548 looks `downloadAsset` up on the module's exports object at
// each call (its own callers and the frame proxy alike), so replacing that
// export covers every path. remotion-same-as-guard.test.ts fails if a Remotion
// bump changes that.

import path from 'path';
import { createRequire } from 'module';

interface DownloadAssetArgs { src: string }
type DownloadAsset = (args: DownloadAssetArgs) => Promise<string>;
interface DownloadModule { downloadAsset: DownloadAsset; __vidtsxSameAsGuard?: true }

/** True for a `same-as` src Remotion could not have made. */
export function isForgedSameAs(src: string): boolean {
  return src.startsWith('same-as') && /[\\/]|\.\./.test(src);
}

/** Remotion's asset-download module, as its own files require it. */
export function remotionDownloadModule(): DownloadModule {
  const req = createRequire(__filename);
  const entry = req.resolve('@remotion/renderer');
  return req(path.join(path.dirname(entry), 'assets', 'download-and-map-assets-to-file.js')) as DownloadModule;
}

/** Install the guard once; later calls do nothing. */
export function guardSameAsAssets(mod: DownloadModule = remotionDownloadModule()): void {
  if (mod.__vidtsxSameAsGuard) return;
  const original = mod.downloadAsset;
  if (typeof original !== 'function') throw new Error('Remotion changed: downloadAsset is not where the same-as guard expects it');
  mod.downloadAsset = async (args: DownloadAssetArgs) => {
    if (typeof args?.src === 'string' && isForgedSameAs(args.src)) {
      throw new Error(`Refused a media path Remotion would read as a file: ${args.src}`);
    }
    return original(args);
  };
  mod.__vidtsxSameAsGuard = true;
}
