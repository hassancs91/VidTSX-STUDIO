// An own-command submit from outside (T36): POST /v1/commands and the MCP
// tool. The body is { folder, command, outputPath?, requestId? }; the command
// is split with no shell (command-line.ts) and passes the gate
// (command-gate.ts). Refused: commands turned off (403), a folder not on the
// list or climbing out of one (403), bad input (400). Accepted: a heavy queue
// job labelled "outside" with its command line. A command new for its folder
// is queued too, but waits as "needs approval" until the user answers in the
// app (T37, D9); nothing from outside can approve it.

import { randomUUID } from 'crypto';
import path from 'path';
import type { OwnCommandSpec, RenderQueueJob } from '../../../shared/ipc/types';
import type { SubmitKind, SubmitOnceDeps } from '../door/submit-once';
import type { SubmitOutcome } from '../door/submit-render';
import type { GateResult } from './command-gate';
import { displayCommandLine, splitCommandLine } from './command-line';
import { climbs, isInside } from './folder-match';
import { realPathDeep } from '../../utils/real-path-deep';

const KNOWN = new Set(['folder', 'command', 'outputPath', 'requestId']);
const REQUEST_ID = /^[A-Za-z0-9._:-]{1,128}$/;

export interface CommandBody {
  folder: string;
  command: string;
  outputPath?: string;
  requestId?: string;
}

export type BodyCheck = { ok: true; value: CommandBody } | { ok: false; field: string; error: string };

export function checkCommandBody(input: unknown): BodyCheck {
  const bad = (field: string, error: string): BodyCheck => ({ ok: false, field, error });
  if (typeof input !== 'object' || input === null || Array.isArray(input)) return bad('body', 'The body must be a JSON object.');
  const r = input as Record<string, unknown>;
  const unknownField = Object.keys(r).find((k) => !KNOWN.has(k));
  if (unknownField) return bad(unknownField, `"${unknownField.slice(0, 40)}" is not a field this call takes.`);
  if (typeof r.folder !== 'string' || r.folder === '') return bad('folder', '"folder" must be the full path of the project folder.');
  if (typeof r.command !== 'string' || r.command.trim() === '') return bad('command', '"command" must be the command line to run, for example "node scripts/render.mjs".');
  if (r.outputPath !== undefined && (typeof r.outputPath !== 'string' || r.outputPath === '' || r.outputPath.length > 1024)) {
    return bad('outputPath', '"outputPath" must be the path of the file the command writes.');
  }
  if (r.requestId !== undefined && !(typeof r.requestId === 'string' && REQUEST_ID.test(r.requestId))) {
    return bad('requestId', '"requestId" must be 1 to 128 letters, digits or . _ : -');
  }
  return { ok: true, value: r as unknown as CommandBody };
}

export interface CommandSubmitDeps extends SubmitOnceDeps {
  gate(spec: OwnCommandSpec): Promise<GateResult>;
  logPathFor(jobId: string): string;
  now(): number;
}

const fail = (status: number, field: string, error: string): SubmitOutcome => ({ ok: false, status, field, error });

/** The declared output file, inside the command's folder (its real form, so a
 *  short 8.3 name of that folder counts as inside, T146); null when it climbs
 *  out. `folder` is the gate's real folder. */
export async function outputIn(
  folder: string,
  given: string | undefined,
  real: (p: string) => Promise<string> = realPathDeep,
): Promise<string | null | undefined> {
  if (given === undefined) return undefined;
  if (climbs(given)) return null;
  const full = await real(path.resolve(folder, given));
  return isInside(full, folder) && full !== path.resolve(folder) ? full : null;
}

export async function submitCommand(body: unknown, callerName: string, deps: CommandSubmitDeps): Promise<SubmitOutcome> {
  const checked = checkCommandBody(body);
  if (!checked.ok) return fail(400, checked.field, checked.error);
  const split = splitCommandLine(checked.value.command);
  if (!split.ok) return fail(400, 'command', split.error);
  const [program, ...args] = split.argv;
  const gate = await deps.gate({ folder: checked.value.folder, program, args });
  if (!gate.ok) return fail(gate.status, gate.field, gate.error);
  const output = await outputIn(gate.folder, checked.value.outputPath);
  if (output === null) return fail(400, 'outputPath', '"outputPath" must be a file inside the command\'s folder.');

  const id = randomUUID();
  const command: OwnCommandSpec = { folder: gate.folder, program, args, ...(output ? { output } : {}) };
  const job: RenderQueueJob = {
    id,
    kind: 'command',
    fileName: displayCommandLine(program, args),
    filePath: gate.folder,
    compositionId: '',
    outputPath: output ?? gate.folder,
    codec: 'h264',
    width: 0,
    height: 0,
    fps: 0,
    status: 'queued',
    progress: 0,
    framesRendered: 0,
    totalFrames: 0,
    createdAt: deps.now(),
    source: 'outside',
    callerName,
    priority: 1,
    command,
    logPath: deps.logPathFor(id),
    ...(gate.approved ? {} : { approvalAskedAt: deps.now() }),
  };
  const queued = deps.queue.submitJob(job);
  return { ok: true, job: deps.queue.get(queued.id) ?? queued, place: deps.queue.waitingPlace(queued.id) };
}

export const COMMAND_SUBMIT: SubmitKind<CommandSubmitDeps> = {
  check: (body) => {
    const c = checkCommandBody(body);
    return c.ok ? { ok: true, requestId: c.value.requestId } : c;
  },
  submit: submitCommand,
};
