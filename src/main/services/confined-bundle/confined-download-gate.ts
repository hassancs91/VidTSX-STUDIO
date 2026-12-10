// The render-side half of a confined bundle's fence (T127). Remotion fetches
// some media in Node, not in the browser (an <Audio>/<Video> track for the
// mix, an <OffthreadVideo> frame), so the page's CSP never sees those. Its
// onDownload hook runs before every such fetch; this one lets through only
// the bundle's own files and data: URLs, records anything else and throws,
// which fails the render.

import { BUNDLE_ROUTE, bundleIdFromUrl } from '../bundle-serve-paths';
import { noteRefusal } from './confined-refusals';

export const REFUSED_DOWNLOAD = 'Outside TSX was refused a file';

/** True when `src` is one of the bundle's own files (or inline data). */
export function isOwnBundleFile(src: string, serveUrl: string): boolean {
  if (src.startsWith('data:')) return true;
  let target: URL;
  let own: URL;
  try {
    target = new URL(src);
    own = new URL(serveUrl);
  } catch {
    return false;
  }
  const id = bundleIdFromUrl(serveUrl);
  if (!id || target.protocol !== 'http:' || target.origin !== own.origin) return false;
  // URL() has already folded any `..` in the path, so a prefix check is exact.
  return target.pathname.startsWith(`${BUNDLE_ROUTE}/${id}/`);
}

/** Remotion's `onDownload` for a confined render of the bundle at `serveUrl`. */
export function confinedDownloadGate(serveUrl: string): (src: string) => undefined {
  const id = bundleIdFromUrl(serveUrl);
  return (src: string) => {
    if (id && isOwnBundleFile(src, serveUrl)) return undefined;
    if (id) noteRefusal(id, src);
    throw new Error(`${REFUSED_DOWNLOAD}: ${src}`);
  };
}
