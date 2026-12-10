// Which bundles are confined (T122) and to what: any entry in the door's
// stored-source folder is TSX sent through the door, so its bundle may read
// only its own files and the packages in the app's install folders.

import path from 'path';
import { app } from 'electron';
import { getAppRoot, getDoorSourcesDir } from '../utils/paths';
import type { BundleConfine } from './bundle-confine';

const same = (a: string, b: string) => path.resolve(a).toLowerCase() === path.resolve(b).toLowerCase();

/** True for a file in the door's stored-source folder. */
export function isDoorSourceEntry(entryFilePath: string, folder: string = getDoorSourcesDir()): boolean {
  return same(path.dirname(path.resolve(entryFilePath)), folder);
}

/** The confine for a door source bundle made of `files`. Packaged, the
 *  app's packages sit in app.asar and app.asar.unpacked. */
export function doorSourceConfine(files: string[], appPath: string = app.getAppPath(), appRoot: string = getAppRoot()): BundleConfine {
  return { files, packageRoots: [appPath, `${appPath}.unpacked`, appRoot] };
}
