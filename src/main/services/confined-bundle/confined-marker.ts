// Which bundles hold TSX sent through the door (T127). The mark is a file in
// the bundle's own folder, so it survives a restart with the bundle: a queued
// door job rendered after a relaunch is still confined. The bundle server
// never serves it (a dotfile).

import fs from 'fs';
import path from 'path';
import { bundleIdFromUrl } from '../bundle-serve-paths';
import { getBundleCacheDir } from '../../utils/paths';

export const CONFINED_MARK = '.door-confined';

/** Mark a freshly made bundle folder as confined. */
export async function markBundleConfined(bundleDir: string): Promise<void> {
  await fs.promises.writeFile(path.join(bundleDir, CONFINED_MARK), 'TSX sent through outside access\n', 'utf-8');
}

/** True for a bundle folder that was marked. */
export function isBundleDirConfined(bundleDir: string): boolean {
  return fs.existsSync(path.join(bundleDir, CONFINED_MARK));
}

/** The confined bundle's id a serve URL names, or null (not ours, or not confined). */
export function confinedBundleId(serveUrl: string, cacheDir?: string): string | null {
  const id = bundleIdFromUrl(serveUrl);
  return id && isBundleDirConfined(path.join(cacheDir ?? getBundleCacheDir(), id)) ? id : null;
}
