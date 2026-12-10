import { join } from 'path';
import type { StudioMediaAsset, StudioProject } from '../../../shared/types/studio';
import { probeMedia } from './media-import';

/** true / false = what ffprobe states; undefined = the file could not be probed. */
async function probeFileAlpha(filePath: string): Promise<boolean | undefined> {
  try {
    return (await probeMedia(filePath, 'video')).hasAlpha === true;
  } catch {
    return undefined;
  }
}

/** A file that cannot be probed reads as opaque: the export goes on as before. */
async function probeFileHasAlpha(filePath: string): Promise<boolean> {
  return (await probeFileAlpha(filePath)) ?? false;
}

/**
 * The project an export serializes, with `probe.hasAlpha` settled for every
 * video asset a video clip plays (X126). The serializer marks the clips of an
 * alpha asset `transparent`, and only those pay for frames with alpha.
 *
 * - An asset imported before 2.0 has no flag: its ORIGINAL is probed here, once
 *   per export. Nothing is written back: no migration, the project file keeps
 *   its shape.
 * - An asset this export reads from another file (a draft's H.264 proxy) is
 *   opaque whatever its flag says.
 *
 * Returns the same object when nothing had to be settled.
 */
export async function resolveAlphaFlags(
  project: StudioProject,
  /** Assets read from a file that is not the original (a draft's proxies). */
  opaqueAssetIds: ReadonlySet<string>,
  hasAlphaOf: (filePath: string) => Promise<boolean> = probeFileHasAlpha,
): Promise<StudioProject> {
  const onTimeline = new Set<string>();
  for (const track of project.timeline.tracks) {
    for (const clip of track.clips) {
      if (clip.kind === 'video' && clip.assetId) onTimeline.add(clip.assetId);
    }
  }
  let changed = false;
  const assets: StudioMediaAsset[] = [];
  for (const asset of project.assets) {
    if (asset.kind !== 'video' || !onTimeline.has(asset.id)) {
      assets.push(asset);
      continue;
    }
    const hasAlpha = opaqueAssetIds.has(asset.id)
      ? false
      : asset.probe.hasAlpha ?? (await hasAlphaOf(asset.path));
    if (hasAlpha === asset.probe.hasAlpha) {
      assets.push(asset);
      continue;
    }
    changed = true;
    assets.push({ ...asset, probe: { ...asset.probe, hasAlpha } });
  }
  return changed ? { ...project, assets } : project;
}

/**
 * Which assets a proxy-source export (a draft) reads from their 540p proxy:
 * asset id → the proxy's absolute path. Call it with the flags SETTLED
 * (resolveAlphaFlags): an asset that carries transparency is left out, so it is
 * read from its original even in a draft (X128). Its proxy is H.264, which has
 * no alpha, and would paint the overlay opaque over the tracks below.
 */
export function proxySourcePaths(project: StudioProject, cacheDir: string): Record<string, string> {
  const paths: Record<string, string> = {};
  for (const asset of project.assets) {
    if (asset.kind !== 'video' || asset.proxy?.status !== 'ready') continue;
    if (asset.probe.hasAlpha === true) continue;
    paths[asset.id] = join(cacheDir, ...asset.proxy.path.split('/'));
  }
  return paths;
}

/** Containers that can carry transparency: the only files probed when a project loads. */
const ALPHA_CONTAINER = /\.(webm|mov)$/i;
const LOAD_PROBES_AT_ONCE = 4;
/** The most a project load waits for these probes, all of them together. */
const LOAD_FILL_LIMIT_MS = 5000;

/** Resolves when the work does, or after ms, whichever comes first. */
async function settledWithin(ms: number, work: Promise<void>): Promise<void> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    await Promise.race([
      work,
      new Promise<void>((resolve) => {
        timer = setTimeout(resolve, ms);
      }),
    ]);
  } finally {
    clearTimeout(timer);
  }
}

/**
 * The project handed to the renderer, with probe.hasAlpha filled for video
 * assets imported before 2.0 (X128): the preview needs the flag to play a
 * transparent WebM from its original instead of its H.264 proxy.
 *
 * - Only a video asset with NO flag whose extension can carry alpha (.webm,
 *   .mov) is probed, once. A project with no such asset is not probed and
 *   comes back as the same object.
 * - A file that cannot be probed (or not in time) keeps no flag: it is tried
 *   again at the next load, and the load never fails or waits long for it.
 * - Nothing is written here. The flag rides on the loaded project and is
 *   saved with the project's next normal save.
 */
export async function fillAlphaFlagsOnLoad(
  project: StudioProject,
  alphaOf: (filePath: string) => Promise<boolean | undefined> = probeFileAlpha,
  limitMs: number = LOAD_FILL_LIMIT_MS,
): Promise<StudioProject> {
  const pending = project.assets.filter(
    (a) =>
      a.kind === 'video' &&
      a.probe !== undefined &&
      a.probe.hasAlpha === undefined &&
      ALPHA_CONTAINER.test(a.path),
  );
  if (pending.length === 0) return project;
  const found = new Map<string, boolean>();
  const probeAll = async (): Promise<void> => {
    for (let i = 0; i < pending.length; i += LOAD_PROBES_AT_ONCE) {
      await Promise.all(
        pending.slice(i, i + LOAD_PROBES_AT_ONCE).map(async (asset) => {
          try {
            const hasAlpha = await alphaOf(asset.path);
            if (hasAlpha !== undefined) found.set(asset.id, hasAlpha);
          } catch {
            // Same as "could not be probed": no flag.
          }
        }),
      );
    }
  };
  await settledWithin(limitMs, probeAll());
  if (found.size === 0) return project;
  const settled = new Map(found);
  return {
    ...project,
    assets: project.assets.map((asset) => {
      const hasAlpha = settled.get(asset.id);
      return hasAlpha === undefined ? asset : { ...asset, probe: { ...asset.probe, hasAlpha } };
    }),
  };
}
