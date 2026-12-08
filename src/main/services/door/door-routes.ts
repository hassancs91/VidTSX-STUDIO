// Every /v1 call the door answers, in one list (each call has its own file
// under routes/).

import { app } from 'electron';
import { logEngine } from '../../../logging/log-engine';
import type { DoorRoute } from './door-app';
import { healthRoute } from './routes/health';
import { rendersRoute } from './routes/renders';
import { jobFollowRoute } from './routes/job-follow';
import { cancelRoute } from './routes/cancel';
import { downloadRoute } from './routes/download';
import { realDoorQueue, type DoorQueue } from './door-queue';
import { doorFolders } from './door-folders';
import { doorSourceStore } from './door-sources';
import { sqliteRequestIds, type RequestIdTable } from './request-ids';

const log = logEngine.createLogger('Door');
let queue: Promise<DoorQueue> | null = null;
const sharedQueue = (): Promise<DoorQueue> => (queue ??= realDoorQueue());
let requests: Promise<RequestIdTable> | null = null;
const requestIds = (): Promise<RequestIdTable> =>
  (requests ??= (async () => sqliteRequestIds((await import('../render-queue-db')).getDb()))());

export function doorRoutes(): DoorRoute[] {
  return [
    healthRoute(() => app.getVersion()),
    jobFollowRoute({ queue: sharedQueue }),
    cancelRoute({ queue: sharedQueue, log }),
    downloadRoute({ queue: sharedQueue }),
    rendersRoute({
      queue: sharedQueue,
      submit: async () => ({
        queue: await sharedQueue(),
        folders: doorFolders,
        storeSource: (submit) => doorSourceStore().store(submit),
        requests: await requestIds(),
      }),
    }),
  ];
}
