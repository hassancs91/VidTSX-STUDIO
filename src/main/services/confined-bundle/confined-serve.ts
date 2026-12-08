// Serving a confined bundle (T127): every response under its path carries the
// confined CSP, so the page the browser builds from it can load nothing else.
// Decided once per bundle, when the server first serves it.

import type { RequestHandler } from 'express';
import { isBundleDirConfined } from './confined-marker';
import { confinedBundleCsp } from './confined-csp';

/** `serve` as is for an ordinary bundle; with the confined CSP for a marked one. */
export function confinedHeaders(bundleDir: string, origin: string, bundleId: string, serve: RequestHandler): RequestHandler {
  if (!isBundleDirConfined(bundleDir)) return serve;
  const csp = confinedBundleCsp(origin, bundleId);
  return (req, res, next) => {
    res.setHeader('Content-Security-Policy', csp);
    serve(req, res, next);
  };
}
