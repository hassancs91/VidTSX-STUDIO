import { useSyncExternalStore } from 'react';
import type { ShotModuleLoader } from '../services/shot-module-loader';

/** Why export will refuse a shot, by shot id. The loader keeps the same object
 *  while the answers are unchanged, so modules arriving re-render nothing here. */
export function useShotExportProblems<C>(loader: ShotModuleLoader<C>): Readonly<Record<string, string>> {
  const read = () => loader.getSnapshot().exportProblems;
  return useSyncExternalStore(loader.subscribe, read, read);
}
