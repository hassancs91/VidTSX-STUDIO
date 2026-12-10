// What a drop zone does with the files dropped on it (B-inv-8), from their
// names alone: the Studio Transitions / Filters panels take a `.vidtsxpack`
// or a single package of their own kind (X181), the Flows gallery takes a
// `.vidtsxflow`, anything else is named once in one
// short message. Pure: the zone's hook (`usePackageDropZone`) only supplies
// the paths (preload `pathForDroppedFile`) and hands them to the panel's own
// import, the same one its Import button uses.

/** What a dropped package is, and the zone that takes it (`data-drop-zone`). */
export type PackageDropKind = 'pack' | 'flow';

export interface PackageDropPlan {
  /** Places (in the dropped list) of the files this zone imports, in drop order. */
  accepted: number[];
  /** Names the zone ignores, each once, in drop order. */
  unsupported: string[];
}

export interface PackageDropResult {
  /** Absolute paths to import, in drop order. */
  paths: string[];
  /** One line for the place the panel shows an import error; null on a clean drop. */
  message: string | null;
}

/**
 * Each zone's extension. The test pins these to the packages' own constants
 * (`PACK_PACKAGE_EXT`, `FLOW_PACKAGE_EXT`); they are spelled here so a panel
 * does not pull both package validators in for two strings.
 */
export const PACKAGE_DROP_EXT: Record<PackageDropKind, string> = { pack: '.vidtsxpack', flow: '.vidtsxflow' };
const KINDS: readonly PackageDropKind[] = ['pack', 'flow'];
/** How many names a message spells out before "and N more". */
const NAMED = 3;

/** What a zone takes when that is more than its kind's one extension. */
export interface PackageDropAccept {
  /** Lower case, with the dot. */
  extensions: readonly string[];
  /** What its message calls one of them: `"x" is not a <noun> (<extensions>).` */
  noun: string;
}

/**
 * The Studio panels (X181): the pack, or a single package of the panel’s own
 * kind: what the panel’s Import picker offers. The test pins both lists to
 * the picker’s source (`packPackageExtensions`); they are spelled here for
 * the reason `PACKAGE_DROP_EXT` is.
 */
export const PACK_DROP_ACCEPT: Record<'transition' | 'filter', PackageDropAccept> = {
  transition: { extensions: ['.vidtsxpack', '.vidtsxtransition'], noun: 'transition package' },
  filter: { extensions: ['.vidtsxpack', '.vidtsxfilter'], noun: 'filter package' },
};

function acceptOf(zone: PackageDropKind, accept?: PackageDropAccept): PackageDropAccept {
  return accept ?? { extensions: [PACKAGE_DROP_EXT[zone]], noun: `${zone} file` };
}

/** The package a file name stands for, by its extension (any case). */
export function packageKindOf(name: string): PackageDropKind | null {
  const lower = name.toLowerCase();
  return KINDS.find((kind) => lower.endsWith(PACKAGE_DROP_EXT[kind])) ?? null;
}

/** `accept` = what the zone takes; without it, its kind’s one extension. */
export function planPackageDrop(
  zone: PackageDropKind,
  names: readonly string[],
  accept?: PackageDropAccept,
): PackageDropPlan {
  const { extensions } = acceptOf(zone, accept);
  const accepted: number[] = [];
  const unsupported: string[] = [];
  names.forEach((name, index) => {
    const lower = name.toLowerCase();
    if (extensions.some((ext) => lower.endsWith(ext))) accepted.push(index);
    else if (!unsupported.includes(name)) unsupported.push(name);
  });
  return { accepted, unsupported };
}

function listed(names: readonly string[]): string {
  const shown = names.slice(0, NAMED).join(', ');
  return names.length > NAMED ? `${shown} and ${names.length - NAMED} more` : shown;
}

/** `unreadable` = accepted files whose place on disk could not be read. */
export function packageDropMessage(
  zone: PackageDropKind,
  unsupported: readonly string[],
  unreadable: readonly string[] = [],
  accept?: PackageDropAccept,
): string | null {
  const { extensions, noun } = acceptOf(zone, accept);
  const ext = extensions.join(', ');
  const parts: string[] = [];
  if (unsupported.length === 1) parts.push(`"${unsupported[0]}" is not a ${noun} (${ext}).`);
  else if (unsupported.length > 1) parts.push(`Not ${noun}s (${ext}): ${listed(unsupported)}.`);
  if (unreadable.length === 1) parts.push(`Could not read where "${unreadable[0]}" is. Use Import instead.`);
  else if (unreadable.length > 1) parts.push(`Could not read where these are: ${listed(unreadable)}. Use Import instead.`);
  return parts.length > 0 ? parts.join(' ') : null;
}

/**
 * The whole drop: which paths to import and what to say. `pathOf` is asked
 * only for the files the zone takes (a path is not read for anything else).
 */
export function resolvePackageDrop(
  zone: PackageDropKind,
  names: readonly string[],
  pathOf: (index: number) => string,
  accept?: PackageDropAccept,
): PackageDropResult {
  const plan = planPackageDrop(zone, names, accept);
  const paths: string[] = [];
  const unreadable: string[] = [];
  for (const index of plan.accepted) {
    const filePath = pathOf(index);
    if (filePath) paths.push(filePath);
    else unreadable.push(names[index]);
  }
  return { paths, message: packageDropMessage(zone, plan.unsupported, unreadable, accept) };
}

/**
 * Several dropped packages are imported one at a time, in drop order: the
 * waiting list after `added` joins it. A path already waiting is not added twice.
 */
export function enqueueDropPaths(queue: readonly string[], added: readonly string[]): string[] {
  const next = [...queue];
  for (const filePath of added) if (!next.includes(filePath)) next.push(filePath);
  return next;
}

/**
 * The next waiting path and the list after it. Null while the zone is blocked
 * (an import is running, or its question is still open) or nothing waits.
 */
export function takeNextDrop(queue: readonly string[], blocked: boolean): { next: string; rest: string[] } | null {
  const [next, ...rest] = queue;
  if (blocked || next === undefined) return null;
  return { next, rest };
}
