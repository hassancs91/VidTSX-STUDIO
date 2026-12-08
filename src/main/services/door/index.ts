// The door (release-1.6 step 5): a local HTTP API on 127.0.0.1 for scripts
// and Claude Code, off by default. app-main opens it at launch when the user
// left it on; shutdown closes it.

import { app, safeStorage } from 'electron';
import { logEngine } from '../../../logging/log-engine';
import { createDoorController, type DoorController } from './door-controller';
import { createDoorApp } from './door-app';
import { closeServer, listenOnLocalhost } from './door-listen';
import { doorStore } from './door-store';
import { doorRootRoutes, doorRoutes } from './door-routes';
import { watchStoredSources } from './door-sources';

const log = logEngine.createLogger('Door');
let controller: DoorController | null = null;

export function getDoor(): DoorController {
  if (controller) return controller;
  controller = createDoorController({
    store: doorStore,
    canEncrypt: () => {
      try {
        return app.isReady() && safeStorage.isEncryptionAvailable();
      } catch {
        return false;
      }
    },
    buildHandler: (getToken) => createDoorApp({ getToken, log, routes: doorRoutes(), rootRoutes: doorRootRoutes() }),
    listen: listenOnLocalhost,
    close: closeServer,
    now: () => Date.now(),
    log,
  });
  return controller;
}

/** At launch: open the door if the user left it on. */
export async function startDoorAtLaunch(): Promise<void> {
  try {
    await watchStoredSources();
  } catch (err) {
    log.error('Could not tidy the stored door sources', err);
  }
  try {
    const state = await getDoor().startAtLaunch();
    if (state.problem) log.warn('The door stayed off at launch', { port: state.port });
  } catch (err) {
    log.error('Could not open the door at launch', err);
  }
}

/** At quit: close the door (never opens it). */
export async function stopDoorForQuit(): Promise<void> {
  if (controller) await controller.stop();
}
