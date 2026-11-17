import { join } from 'path';
import type { StudioMediaAsset, StudioProject } from '../../../shared/types/studio';
import { probeMedia } from './media-import';

/** A file that cannot be probed reads as opaque: the export goes on as before. */
async function probeFileHasAlpha(filePath: string): Promise<boolean> {
  try {
    return (await probeMedia(filePath, 'video')).hasAlpha === true;
  } catch {
    return false;
  }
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
