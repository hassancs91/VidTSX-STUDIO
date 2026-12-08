// Every /v1 call the door answers, in one list (each call has its own file
// under routes/).

import { app } from 'electron';
import type { DoorRoute } from './door-app';
import { healthRoute } from './routes/health';
import { rendersRoute } from './routes/renders';
import { jobFollowRoute } from './routes/job-follow';
import { realDoorQueue, type DoorQueue } from './door-queue';
import { doorFolders } from './door-folders';
import { doorSourceStore } from './door-sources';

let queue: Promise<DoorQueue> | null = null;
const sharedQueue = (): Promise<DoorQueue> => (queue ??= realDoorQueue());

export function doorRoutes(): DoorRoute[] {
  return [
    healthRoute(() => app.getVersion()),
    jobFollowRoute({ queue: sharedQueue }),
    rendersRoute({
      queue: sharedQueue,
      submit: async () => ({
        queue: await sharedQueue(),
        folders: doorFolders,
        storeSource: (submit) => doorSourceStore().store(submit),
      }),
    }),
  ];
}
