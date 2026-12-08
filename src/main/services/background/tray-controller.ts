// Keeps the tray icon in step with the render queue (T24): creates it on
// demand, rebuilds its menu when the queue changes, runs the menu's actions.
// Electron is behind `makeTray`, so this is tested with a fake.

import { buildTrayModel, countQueue, type TrayAction, type TrayModel, type TrayUpdate } from './tray-menu-model';
import type { RenderQueueJob } from '../../../shared/ipc/types';

export interface TrayHandle {
  show(model: TrayModel, onAction: (action: TrayAction) => void): void;
  destroy(): void;
}

export interface QueueSnapshot {
  jobs: Pick<RenderQueueJob, 'status'>[];
  paused: boolean;
}

export interface TrayControllerDeps {
  /** Throws when the icon cannot be made (no image, no notification area). */
  makeTray(onOpen: () => void): TrayHandle;
  readQueue(): QueueSnapshot;
  subscribeQueue(onChanged: (snapshot: QueueSnapshot) => void): () => void;
  run(action: TrayAction): void;
  log: { info(msg: string, ctx?: Record<string, unknown>): void; error(msg: string, err?: unknown, ctx?: Record<string, unknown>): void };
}

export interface TrayController {
  /** Create the icon when it is missing. False (and logged) when it cannot be made. */
  ensure(): boolean;
  destroy(): void;
  isReady(): boolean;
  /** The model last shown (for tests and the test hook). */
  model(): TrayModel | null;
  /** Run a menu action as a click would. */
  act(action: TrayAction): void;
  /** A ready update to offer in the menu (T26), or null to remove the entry. */
  setUpdate(update: TrayUpdate): void;
}

export function createTrayController(deps: TrayControllerDeps): TrayController {
  let handle: TrayHandle | null = null;
  let unsubscribe: (() => void) | null = null;
  let lastModel: TrayModel | null = null;
  let lastSnapshot: QueueSnapshot = { jobs: [], paused: false };
  let update: TrayUpdate = null;

  const act = (action: TrayAction): void => {
    try {
      deps.run(action);
    } catch (err) {
      deps.log.error('A tray menu action failed', err, { action });
    }
  };

  const render = (snapshot: QueueSnapshot): void => {
    lastSnapshot = snapshot;
    if (!handle) return;
    lastModel = buildTrayModel(countQueue(snapshot.jobs, snapshot.paused), update);
    try {
      handle.show(lastModel, act);
    } catch (err) {
      deps.log.error('Could not update the tray menu', err);
    }
  };

  return {
    ensure() {
      if (handle) return true;
      try {
        handle = deps.makeTray(() => act('open'));
      } catch (err) {
        handle = null;
        deps.log.error('Could not create the tray icon, so closing the window will quit the app', err);
        return false;
      }
      try {
        render(deps.readQueue());
      } catch (err) {
        deps.log.error('Could not read the render queue for the tray', err);
        render({ jobs: [], paused: false });
      }
      unsubscribe = deps.subscribeQueue(render);
      deps.log.info('Tray icon created');
      return true;
    },
    destroy() {
      unsubscribe?.();
      unsubscribe = null;
      if (handle) {
        try {
          handle.destroy();
        } catch (err) {
          deps.log.error('Could not remove the tray icon', err);
        }
        deps.log.info('Tray icon removed');
      }
      handle = null;
      lastModel = null;
    },
    isReady: () => handle !== null,
    model: () => lastModel,
    act,
    setUpdate(next) {
      const same = next?.version === update?.version && (next === null) === (update === null);
      update = next;
      if (!same) render(lastSnapshot);
    },
  };
}
