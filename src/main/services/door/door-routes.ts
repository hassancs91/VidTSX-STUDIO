// Every call the door answers, in one list (each /v1 call has its own file
// under routes/; the MCP server under mcp/).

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
import { doorMcpRoute } from './mcp/door-mcp-route';
import type { SubmitOnceDeps } from './submit-once';
import { commandsRoute } from './routes/commands';
import { commandSubmitDeps, type CommandSubmitDeps } from '../own-command';

const log = logEngine.createLogger('Door');
let queue: Promise<DoorQueue> | null = null;
const sharedQueue = (): Promise<DoorQueue> => (queue ??= realDoorQueue());
let requests: Promise<RequestIdTable> | null = null;
const requestIds = (): Promise<RequestIdTable> =>
  (requests ??= (async () => sqliteRequestIds((await import('../render-queue-db')).getDb()))());

const submitDeps = async (): Promise<SubmitOnceDeps> => ({
  queue: await sharedQueue(),
  folders: doorFolders,
  storeSource: (submit) => doorSourceStore().store(submit),
  requests: await requestIds(),
});

const commandDeps = async (): Promise<CommandSubmitDeps> => commandSubmitDeps(await submitDeps());

/** Calls outside /v1: the MCP server (T34), same queue and rules. */
export function doorRootRoutes(): DoorRoute[] {
  return [doorMcpRoute({ queue: sharedQueue, submit: submitDeps, commands: commandDeps, log, version: () => app.getVersion() })];
}

export function doorRoutes(): DoorRoute[] {
  return [
    healthRoute(() => app.getVersion()),
    jobFollowRoute({ queue: sharedQueue }),
    cancelRoute({ queue: sharedQueue, log }),
    downloadRoute({ queue: sharedQueue }),
    rendersRoute({
      queue: sharedQueue,
      submit: submitDeps,
    }),
    commandsRoute({ submit: commandDeps }),
  ];
}
