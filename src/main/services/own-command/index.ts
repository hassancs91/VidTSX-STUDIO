// Own-command jobs (release-1.6 PLAN step 6, T36): a project's own render
// command run as a heavy queue job, off by default, only in allowed folders
// and only when approved. This file wires the parts to the real settings,
// file system and launcher; each rule lives in its own file beside it.

import fs from 'fs';
import path from 'path';
import type { OwnCommandSpec, RenderQueueJob } from '../../../shared/ipc/types';
import type { RenderJobOutcome, RenderJobSink } from '../render-queue/run-render-job';
import { getRenderQueueDir } from '../render-queue-db';
import { totalCores } from '../render-queue/queue-settings';
import { checkCommand, type GateResult } from './command-gate';
import { launchCommand } from './launch-command';
import { declaredOutput, fileTime, newestOutput } from './output-report';
import { ownCommandSettings } from './own-command-settings';
import { runCommandJob } from './run-command-job';
import type { CommandSubmitDeps } from './submit-command';
import type { SubmitOnceDeps } from '../door/submit-once';

export { cancelCommand } from './run-command-job';
export { COMMAND_SUBMIT } from './submit-command';
export type { CommandSubmitDeps } from './submit-command';

/** Where command jobs' full logs are kept: beside the queue's database. */
export function commandLogDir(): string {
  return path.join(getRenderQueueDir(), 'command-logs');
}

export function commandGate(spec: OwnCommandSpec): Promise<GateResult> {
  return checkCommand(spec, { settings: ownCommandSettings, env: process.env });
}

/** The door's submit deps plus what a command submit needs. */
export function commandSubmitDeps(base: SubmitOnceDeps): CommandSubmitDeps {
  return {
    ...base,
    gate: commandGate,
    logPathFor: (id) => path.join(commandLogDir(), `${id}.log`),
    now: () => Date.now(),
  };
}

/** Run a queued command job in its slot (the render queue's runner). */
export function runOwnCommandJob(
  job: RenderQueueJob,
  sink: RenderJobSink,
  isCancelled: () => boolean,
  coreShare: number | undefined,
): Promise<RenderJobOutcome> {
  return runCommandJob(job, sink, isCancelled, coreShare, {
    gate: (j) => (j.command ? commandGate(j.command) : Promise.resolve({ ok: false, status: 400, field: 'command', error: 'This job holds no command to run.' })),
    launch: launchCommand,
    openLog: (file) => {
      fs.mkdirSync(path.dirname(file), { recursive: true });
      return fs.createWriteStream(file, { flags: 'w' });
    },
    findOutput: newestOutput,
    declaredOutput,
    fileTime,
    totalCores: totalCores(),
    now: () => Date.now(),
  });
}
