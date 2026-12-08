// Runs one own-command job inside its queue slot (T36): the gate again, then
// the program through the launcher (no shell, low priority, the slot's core
// share as a CPU cap for the whole tree), its output into the job's log, a
// percent it prints as progress, and the report when it ends. Cancel ends
// the whole process tree. The log file and the kept tail are bounded (T130).

import type { Writable } from 'stream';
import type { RenderQueueJob } from '../../../shared/ipc/types';
import type { RenderJobOutcome, RenderJobSink } from '../render-queue/run-render-job';
import type { LaunchedCommand, LaunchSpec } from './launch-command';
import type { GateResult } from './command-gate';
import { NOT_APPROVED } from './command-gate';
import { displayCommandLine } from './command-line';
import { formatDuration, percentIn } from './output-report';
import { LogTail } from './log-tail';
import { boundedLog } from './bounded-log';

export interface CommandJobDeps {
  gate(job: RenderQueueJob): Promise<GateResult>;
  launch(spec: LaunchSpec): LaunchedCommand;
  openLog(file: string): Writable;
  findOutput(folder: string, since: number): Promise<{ file: string; size: number } | null>;
  declaredOutput(file: string, folder: string, before: number | null): Promise<{ file: string; size: number } | null>;
  /** A file's change time, or null when it does not exist. */
  fileTime(file: string): Promise<number | null>;
  totalCores: number;
  now(): number;
  /** The log file's size limit (bounded-log's MAX_LOG_BYTES when missing). */
  maxLogBytes?: number;
}

const running = new Map<string, () => void>();

/** End a running command job's whole process tree. False when none runs. */
export function cancelCommand(jobId: string): boolean {
  const kill = running.get(jobId);
  if (!kill) return false;
  kill();
  return true;
}

function closeLog(log: Writable): Promise<void> {
  return new Promise((resolve) => {
    log.once('error', () => resolve());
    log.end(() => resolve());
  });
}

export async function runCommandJob(
  job: RenderQueueJob,
  sink: RenderJobSink,
  isCancelled: () => boolean,
  coreShare: number | undefined,
  deps: CommandJobDeps,
): Promise<RenderJobOutcome> {
  const spec = job.command;
  if (!spec || !job.logPath) return { success: false, error: 'This job holds no command to run.' };
  const gate = await deps.gate(job);
  if (!gate.ok) return { success: false, error: gate.error };
  if (!gate.approved) return { success: false, error: NOT_APPROVED };
  if (isCancelled()) return { success: false, error: 'Cancelled' };

  // The declared output as it was before the run: only a change by this run counts (T133).
  const before = spec.output ? await deps.fileTime(spec.output) : null;
  const log = deps.openLog(job.logPath);
  log.on('error', () => undefined); // A full disk must not crash the run; the tail is still kept.
  const tail = new LogTail();
  const logOut = boundedLog(log, deps.maxLogBytes);
  const started = deps.now();
  log.write(`# ${new Date(started).toISOString()}  ${displayCommandLine(spec.program, spec.args)}\n# in ${gate.folder}\n`);
  sink.progress(0, 'rendering', 'Running the command');

  const run = deps.launch({ programFile: gate.programFile, args: spec.args, cwd: gate.folder, cores: coreShare, totalCores: deps.totalCores });
  running.set(job.id, () => run.kill());
  const take = (chunk: Buffer) => {
    logOut.write(chunk);
    const text = chunk.toString('utf8');
    tail.push(text);
    const pct = percentIn(text);
    if (pct !== null) sink.progress(pct, 'rendering');
  };
  run.stdout.on('data', take);
  run.stderr.on('data', take);
  let code: number | null;
  try {
    code = await run.exited;
  } finally {
    running.delete(job.id);
  }
  const took = deps.now() - started;
  log.write(`\n# ended with exit code ${code ?? 'none'} after ${formatDuration(took)}\n`);
  await closeLog(log);

  if (isCancelled()) return { success: false, error: 'Cancelled' };
  if (code !== 0) {
    return {
      success: false,
      error: code === null ? 'The command was stopped before it finished.' : `The command ended with exit code ${code}.`,
      message: tail.text(),
    };
  }
  const made = spec.output ? await deps.declaredOutput(spec.output, gate.folder, before) : await deps.findOutput(gate.folder, started);
  if (spec.output && !made) {
    return { success: false, error: `The command ended without writing "${spec.output}" during this run.`, message: tail.text() };
  }
  const tookText = `Took ${formatDuration(took)}.`;
  if (!made) return { success: true, message: `${tookText} No new video file was found in its folder.` };
  return { success: true, outputPath: made.file, fileSize: made.size, message: tookText };
}
