// Confines a render bundle to its own files and the app's packages (T122).
// TSX source sent through the door is bundled with this webpack plugin: every
// file webpack resolves (imports, require, AMD, `new URL(..., import.meta.url)`
// assets) and every folder it would scan (require.context, expression
// requires) must be one of the bundle's own entry files or sit in a
// node_modules folder of the app. Anything else stops the bundle with a plain
// message, so no file elsewhere on the box is ever inlined into the video.

import path from 'path';
import type { Compiler } from 'webpack';

export interface BundleConfine {
  /** The exact files the bundle is made of (source, wrapper, rewritten copies). */
  files: string[];
  /** Folders whose own `node_modules` may be read (the app's install folders). */
  packageRoots: string[];
}

const PLUGIN = 'VidtsxBundleConfine';

const norm = (p: string, platform: NodeJS.Platform): string => {
  const full = path.resolve(p);
  return platform === 'win32' ? full.toLowerCase() : full;
};

/** True when webpack may read `file` (a file or, for a context, a folder). */
export function confinedPathAllowed(file: string, confine: BundleConfine, platform: NodeJS.Platform = process.platform): boolean {
  const target = norm(file, platform);
  if (confine.files.some((f) => norm(f, platform) === target)) return true;
  const parts = target.split(path.sep);
  const nm = parts.indexOf('node_modules');
  if (nm <= 0) return false;
  const root = parts.slice(0, nm).join(path.sep);
  return confine.packageRoots.some((r) => norm(r, platform) === root);
}

/** The message the bundle fails with; names only the file, never its folder. */
export function confinedRefusal(file: string): string {
  return `The source may use only its own file and the packages the app ships, but the bundle reached "${path.basename(file)}". Nothing outside the source was read.`;
}

/** The file a resolved module reads: the resolver's path without query, else the resource. */
function resolvedPath(createData: { resource?: string; resourceResolveData?: { path?: string | false } }): string | null {
  const fromResolver = createData.resourceResolveData?.path;
  const resource = typeof fromResolver === 'string' ? fromResolver : createData.resource;
  // `data:` and other non-file resources read nothing from disk.
  return resource && path.isAbsolute(resource) ? resource : null;
}

export class BundleConfinePlugin {
  constructor(private readonly confine: BundleConfine) {}

  apply(compiler: Compiler): void {
    compiler.hooks.normalModuleFactory.tap(PLUGIN, (factory) => {
      factory.hooks.afterResolve.tap(PLUGIN, (resolveData) => {
        const file = resolvedPath(resolveData.createData as { resource?: string; resourceResolveData?: { path?: string | false } });
        if (file && !confinedPathAllowed(file, this.confine)) throw new Error(confinedRefusal(file));
        return undefined;
      });
    });
    compiler.hooks.contextModuleFactory.tap(PLUGIN, (factory) => {
      factory.hooks.afterResolve.tap(PLUGIN, (data) => {
        const folder = (data as { resource?: string } | false) ? (data as { resource?: string }).resource : undefined;
        if (folder && !confinedPathAllowed(folder, this.confine)) throw new Error(confinedRefusal(folder));
        return undefined;
      });
    });
  }
}
