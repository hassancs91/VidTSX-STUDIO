// Removing ONE installed pack item — a transition or a filter (B-inv-9). The
// undo of what an install writes (pack-install.ts): the item's file under
// `<installedRoot>/<packId>/<subdir>/` and its entry in that pack's pack.json.
//
// Main does not know which projects use the item, so its job is narrow:
//   - only an item of an INSTALLED pack — a pack id the app ships is refused;
//   - only inside the installed-packs folder — the id must be a safe
//     `<pack>/<item>` pair, and a pack folder that is a link out of the root
//     is refused before anything is read or deleted;
//   - the file goes first, then the manifest, so a failure half-way leaves a
//     state the loaders already handle (declared but missing = not listed)
//     and a second call finishes the job;
//   - a pack's last item takes the pack folder with it (parked under a
//     dot-name first — the loaders skip those), so the same package installs
//     again as new. A folder that still holds something else stays.
// A document that uses a removed item keeps its id: the boundary renders as a
// crossfade (a filter: the plain picture) until the item is installed again.

import crypto from 'crypto';
import fs from 'fs/promises';
import path from 'path';
import type { StudioPackItemRemoveCode, StudioPackItemRemoved } from '../../../shared/ipc/types';
import { namespacedId, parseTemplateId } from '../../../shared/studio/caption-pack';
import { PACK_KINDS, PACK_PACKAGE_MANIFEST, packItemPath, type PackItemType } from '../../../shared/studio/pack-package';
import { writeAtomic } from './pack-install';
import { installedEntries, readInstalledPack } from './pack-package';

export interface PackItemRemoveDeps {
  builtinRoot: string;
  installedRoot: string;
}

export type PackItemRemoveOutcome =
  | { ok: true; removed: StudioPackItemRemoved }
  | { ok: false; code: Exclude<StudioPackItemRemoveCode, 'failed'>; error: string };

/** True when `target` is `root` or below it — by path; links are not followed. */
export function isPathInside(root: string, target: string): boolean {
  const relative = path.relative(path.resolve(root), path.resolve(target));
  return relative === '' || (relative !== '..' && !relative.startsWith(`..${path.sep}`) && !path.isAbsolute(relative));
}

/** The list rows' flag: only an item whose file sits in the installed-packs
 *  folder can be removed (a built-in lives in the app's resources). */
export function removableFlag(installedRoot: string, filePath: string): { removable?: true } {
  return isPathInside(installedRoot, filePath) ? { removable: true } : {};
}

async function isDirectory(target: string): Promise<boolean> {
  try {
    return (await fs.stat(target)).isDirectory();
  } catch {
    return false;
  }
}

/** Where `target` really is, links followed; null when it is not there. */
async function realPath(target: string): Promise<string | null> {
  try {
    return await fs.realpath(target);
  } catch {
    return null;
  }
}

const refuse = (code: Exclude<StudioPackItemRemoveCode, 'failed'>, error: string): PackItemRemoveOutcome => ({ ok: false, code, error });

/** Something other than pack items still lives in this manifest (a caption
 *  pack's `type` and templates share the installed root). */
function holdsMore(manifest: Record<string, unknown>): boolean {
  return typeof manifest.type === 'string' || Object.values(manifest).some((value) => Array.isArray(value) && value.length > 0);
}

/** Drop the emptied pack folder: out of the loaders' sight first, then deleted. */
async function removePackFolder(installedRoot: string, packDir: string, packId: string): Promise<boolean> {
  const parked = path.join(installedRoot, `.removed-${packId}-${crypto.randomBytes(4).toString('hex')}`);
  try {
    await fs.rename(packDir, parked);
  } catch {
    return false; // a file in it is held open — the caller leaves an empty pack instead
  }
  await fs.rm(parked, { recursive: true, force: true, maxRetries: 3, retryDelay: 50 }).catch(() => undefined);
  return true;
}

/**
 * Remove one item of one installed pack. A refusal writes nothing; removing
 * twice answers `not-found` the second time.
 */
export async function removeInstalledPackItem(
  request: { type: PackItemType; kind: string },
  deps: PackItemRemoveDeps,
): Promise<PackItemRemoveOutcome> {
  const spec = PACK_KINDS.find((kind) => kind.type === request.type);
  const ids = typeof request.kind === 'string' ? parseTemplateId(request.kind) : null;
  if (!spec || !ids) return refuse('invalid-id', 'That is not the id of an installed transition or filter.');
  const { packId, itemId } = ids;
  const kind = namespacedId(packId, itemId);

  // Built-ins win a duplicate pack id, so the listed item is the app's own.
  if (await isDirectory(path.join(deps.builtinRoot, packId))) {
    return refuse('built-in', `The ${spec.noun} "${kind}" ships with VidTSX and cannot be removed.`);
  }

  const packDir = path.join(deps.installedRoot, packId);
  const itemFile = path.join(packDir, packItemPath(spec, itemId));
  const outside = refuse('outside-packs-folder', `The pack "${packId}" is not inside the installed packs folder — nothing was removed.`);
  if (!isPathInside(deps.installedRoot, packDir) || !isPathInside(packDir, itemFile)) return outside;
  // A junction or symlink can put a folder of the root somewhere else entirely.
  const realRoot = await realPath(deps.installedRoot);
  for (const folder of [packDir, path.dirname(itemFile)]) {
    const real = await realPath(folder);
    if (real !== null && (realRoot === null || !isPathInside(realRoot, real))) return outside;
  }

  const installed = await readInstalledPack(deps.installedRoot, packId);
  const entries = installedEntries(installed?.raw, spec);
  if (!installed || !entries.some((entry) => entry.id === itemId)) {
    return refuse('not-found', `The ${spec.noun} "${kind}" is not installed.`);
  }

  await fs.rm(itemFile, { force: true });

  const remaining = entries.filter((entry) => entry.id !== itemId);
  const manifest: Record<string, unknown> = { ...installed.raw };
  if (remaining.length > 0) manifest[spec.manifestKey] = remaining;
  else {
    // An absent array, never an empty one: that kind's loader then passes the pack over silently.
    delete manifest[spec.manifestKey];
    await fs.rmdir(path.dirname(itemFile)).catch(() => undefined); // only when empty
  }

  const packRemoved = !holdsMore(manifest) && (await removePackFolder(deps.installedRoot, packDir, packId));
  if (!packRemoved) await writeAtomic(path.join(packDir, PACK_PACKAGE_MANIFEST), JSON.stringify(manifest, null, 2));

  return { ok: true, removed: { type: spec.type, kind, packId, itemId, packRemoved } };
}
