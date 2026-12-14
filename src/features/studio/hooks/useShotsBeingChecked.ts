import { useSyncExternalStore } from 'react';
import type { ShotModuleLoader } from '../services/shot-module-loader';

/** True while some shots have not loaded yet, so the list of shots that export
 *  will refuse can still grow. */
export function useShotsBeingChecked<C>(loader: ShotModuleLoader<C>): boolean {
  const read = () => {
    const { synced, settled, total } = loader.getSnapshot();
    return !synced || settled < total;
  };
  return useSyncExternalStore(loader.subscribe, read, read);
}
