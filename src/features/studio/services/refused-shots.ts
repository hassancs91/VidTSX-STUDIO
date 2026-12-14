// Which shots of a document export will refuse: the ones the export would
// really render (the same selection as main's createExportEntry), matched with
// the reasons the preview received. Pass a range's already trimmed document.

import { serializeTimeline } from '@shared/studio/serialize';
import { referencedShotIds } from '@shared/studio/shots';
import type { StudioProject } from '@shared/types/studio';

export interface RefusedShot {
  id: string;
  name: string;
  reason: string;
}

export function refusedShots(project: StudioProject, problems: Readonly<Record<string, string>>): RefusedShot[] {
  if (Object.keys(problems).length === 0) return [];
  const assetIds = new Set(project.assets.map((a) => a.id));
  // Only the shot ids are read, so an asset's id stands in for its URL.
  const serialized = serializeTimeline(project, (assetId) => (assetIds.has(assetId) ? assetId : null));
  const names = new Map(project.shots.map((s) => [s.id, s.name]));
  return referencedShotIds(serialized).flatMap((id) =>
    Object.hasOwn(problems, id) ? [{ id, name: names.get(id) ?? id, reason: problems[id] }] : [],
  );
}
