// Where an outside job may write (T29, PLAN step 5): its own folder
// (<output folder>/outside) by default, or a caller-given path that stays
// inside an allowed folder. `..` that leaves them, another drive, or a wrong
// extension is refused; nothing is written for a refused path. Containment is
// judged on the real form of both sides (T146): an 8.3 short name and its long
// name are one folder, and a junction out of an allowed folder is outside it.

import path from 'path';
import { realPathDeep } from '../../utils/real-path-deep';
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
 *  path is read from the outside folder. The path given back is the real one,
 *  so two spellings of one file claim the same name. */
export async function checkOutputPath(
  given: string | undefined,
  codec: RenderCodec,
  roots: { outside: string; allowed: string[] },
  real: (p: string) => Promise<string> = realPathDeep,
): Promise<OutputCheck> {
  if (given === undefined) return { ok: true };
  const full = path.isAbsolute(given) ? path.resolve(given) : path.resolve(roots.outside, given);
  const ext = `.${extensionForCodec(codec)}`;
  if (path.extname(full).toLowerCase() !== ext) return { ok: false, error: `"outputPath" must end in ${ext} for codec ${codec}.` };
  const realFull = await real(full);
  const realRoots = await Promise.all([roots.outside, ...roots.allowed].map((root) => real(root)));
  const inside = realRoots.some((root) => isInside(root, realFull) && path.resolve(realFull) !== path.resolve(root));
  if (!inside) return { ok: false, error: '"outputPath" must be inside the box\'s outside folder or an allowed folder.' };
  return { ok: true, path: realFull };
}
