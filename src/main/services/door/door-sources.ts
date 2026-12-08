// The app's one store of door sources (T30), in userData/door-sources, and its
// upkeep: at launch remove files no queue row holds; afterwards remove a
// job's file when "Clear finished" removes its row.

import { logEngine } from '../../../logging/log-engine';
import { getDoorSourcesDir } from '../../utils/paths';
import { createSourceStore, type SourceStore } from './source-store';

const log = logEngine.createLogger('DoorSources');
let store: SourceStore | null = null;
let watching = false;

export function doorSourceStore(): SourceStore {
  return (store ??= createSourceStore({ folder: getDoorSourcesDir, log }));
}

/** Once per run, at launch (before the door opens). */
export async function watchStoredSources(): Promise<void> {
  if (watching) return;
  watching = true;
  const q = await import('../render-queue');
  const sources = doorSourceStore();
  q.onRowsCleared((jobs) => {
    const files = jobs.map((job) => job.filePath).filter((p): p is string => typeof p === 'string' && sources.owns(p));
    if (files.length === 0) return;
    void (async () => {
      const removed = await sources.remove(files);
      log.info('Removed stored door sources of cleared rows', { removed });
    })();
  });
  const removed = await sources.sweep(q.getRenderQueue().list().map((job) => job.filePath));
  if (removed > 0) log.info('Removed stored door sources no row holds', { removed });
}
