// The Content-Security-Policy every page of a confined bundle is served with
// (T127). Whoever opens the bundle (listing its compositions, a render, a
// still, a GIF/WebP frame run), the browser may load only the bundle's own
// files, the font proxy, and data:/blob: made in the page. Everything else
// is refused by the browser itself: the bundle server's `/asset?path=` and
// `/asset-root/` routes, the preview server, Remotion's frame proxy, file://
// and the internet. Each refusal is reported to REFUSAL_ROUTE so the render
// can fail with a plain message naming what was refused.

import { BUNDLE_ROUTE } from '../bundle-serve-paths';

export const REFUSAL_ROUTE = '/door-refused';

/** The policy for bundle `bundleId` served at `origin` (http://127.0.0.1:<port>). */
export function confinedBundleCsp(origin: string, bundleId: string): string {
  const base = origin.replace(/\/+$/, '');
  const own = `${base}${BUNDLE_ROUTE}/${bundleId}/`;
  const fonts = `${base}/fonts`;
  const directives = [
    "default-src 'none'",
    `script-src ${own} 'unsafe-inline' 'unsafe-eval' blob:`,
    `style-src ${own} ${fonts} 'unsafe-inline' data: blob:`,
    `img-src ${own} data: blob:`,
    `media-src ${own} data: blob:`,
    `font-src ${own} ${fonts} data: blob:`,
    `connect-src ${own} ${fonts} data: blob:`,
    `worker-src ${own} blob:`,
    `child-src ${own} blob:`,
    `frame-src ${own} blob:`,
    "object-src 'none'",
    "manifest-src 'none'",
    "base-uri 'none'",
    "form-action 'none'",
    `report-uri ${REFUSAL_ROUTE}/${bundleId}`,
  ];
  return directives.join('; ');
}
