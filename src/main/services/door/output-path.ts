// Where an outside job may write (T29, PLAN step 5): its own folder
// (<output folder>/outside) by default, or a caller-given path that stays
// inside an allowed folder. `..` that leaves them, another drive, or a wrong
// extension is refused; nothing is written for a refused path.

import path from 'path';
import { extensionForCodec } from '../../../shared/render-output-path';
import type { RenderCodec } from '../../../shared/ipc/types';

export type OutputCheck = { ok: true; path?: string } | { ok: false; error: string };

/** True when `child` is `root` or inside it (case-insensitive on Windows). */
export function isInside(root: string, child: string, platform: NodeJS.Platform = process.platform): boolean {
  const norm = (p: string) => (platform === 'win32' ? p.toLowerCase() : p);
  const rel = path.relative(norm(path.resolve(root)), norm(path.resolve(child)));
  return rel === '' || (!rel.startsWith('..') && !path.isAbsolute(rel));
}

/** No path: the default name in the outside folder (undefined). A relative
 *  path is read from the outside folder. */
export function checkOutputPath(given: string | undefined, codec: RenderCodec, roots: { outside: string; allowed: string[] }): OutputCheck {
  if (given === undefined) return { ok: true };
  const full = path.isAbsolute(given) ? path.resolve(given) : path.resolve(roots.outside, given);
  const ext = `.${extensionForCodec(codec)}`;
  if (path.extname(full).toLowerCase() !== ext) return { ok: false, error: `"outputPath" must end in ${ext} for codec ${codec}.` };
  const inside = [roots.outside, ...roots.allowed].some((root) => isInside(root, full) && path.resolve(full) !== path.resolve(root));
  if (!inside) return { ok: false, error: '"outputPath" must be inside the box\'s outside folder or an allowed folder.' };
  return { ok: true, path: full };
}
