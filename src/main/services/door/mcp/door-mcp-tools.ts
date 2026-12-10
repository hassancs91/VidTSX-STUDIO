// The door's MCP tools (T34): submit, status, wait, cancel, list and
// download (T137) - the
// same calls as the HTTP API with the same rules (the waiting cap and request
// ids via submit-once.ts, cancel rights via cancel-outside.ts). There is no
// Start now tool (D6) and no tool that approves anything. submit_command
// (T36) queues a project's own command under the same rules as POST
// /v1/commands. A refusal is a tool error carrying the same plain message the
// HTTP call gives. download takes a job id only (never a path) and names the
// door address that serves the file plus where it lies on this computer.

import { z } from 'zod';
import type { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import type { CallToolResult } from '@modelcontextprotocol/sdk/types.js';
import { DOOR_CODECS } from '../submit-check';
import type { DoorQueue } from '../door-queue';
import { doorJob } from '../job-view';
import { hasEnded, waitForJob, WAIT_MAX_SECONDS } from '../job-wait';
import { submitOnce, type SubmitOnceDeps } from '../submit-once';
import { cancelOutsideJob, JOB_ID, NO_SUCH_JOB } from '../cancel-outside';
import { contentTypeOf, downloadName } from '../routes/download';
import { downloadAddress, finishedFile } from '../finished-file';
import { PAGE_DEFAULT, PAGE_MAX } from '../routes/renders';
import { COMMAND_SUBMIT, type CommandSubmitDeps } from '../../own-command';

export const DOOR_TOOL_NAMES = ['submit', 'submit_command', 'status', 'wait', 'cancel', 'list', 'download'] as const;

export interface DoorToolDeps {
  queue: () => Promise<DoorQueue>;
  submit: () => Promise<SubmitOnceDeps>;
  /** Own-command submits (T36); absent = no submit_command tool. */
  commands?: () => Promise<CommandSubmitDeps>;
  log: { info(message: string, meta?: Record<string, unknown>): void };
}

const reply = (data: unknown): CallToolResult => ({ content: [{ type: 'text', text: JSON.stringify(data, null, 2) }] });
const refuse = (error: string): CallToolResult => ({ isError: true, content: [{ type: 'text', text: error }] });

const jobId = z.string().describe('The job id the submit returned.');

const submitShape = {
  filePath: z.string().optional().describe('A .tsx file on this computer. Send this or "source", not both.'),
  source: z.string().optional().describe('The TSX itself: one self-contained file using only the packages the app ships, media by URL.'),
  sourceName: z.string().optional().describe('A short name for the stored source file.'),
  compositionId: z.string().optional().describe('The composition to render (default: the file\'s compositionConfig id).'),
  props: z.record(z.string(), z.unknown()).optional().describe('Input props for the composition.'),
  codec: z.enum(DOOR_CODECS as [string, ...string[]]).optional().describe('Default h264.'),
  outputPath: z.string().optional().describe('Where to write the file; only inside the allowed folders. Default: Videos\\VidTSX\\outside.'),
  crf: z.number().int().optional(),
  scale: z.number().optional(),
  muted: z.boolean().optional(),
  requestId: z.string().optional().describe('Send the same id again after a lost reply to get the first job back instead of a second render.'),
};

/** Adds the tools to a server made for one request from one caller. */
export function registerDoorTools(server: McpServer, deps: DoorToolDeps, callerName: string): void {
  const logCall = (tool: string, result: string, id?: string) =>
    deps.log.info('Door MCP call', { caller: callerName, tool, ...(id ? { jobId: id.slice(0, 64) } : {}), result });

  server.registerTool(
    'submit',
    { description: 'Queue a render in VidTSX. Returns the job and its place in the start order (1 = next). It renders in the background; use wait or status to follow it.', inputSchema: submitShape },
    async (args) => {
      const outcome = await submitOnce(args, callerName, await deps.submit());
      if (!outcome.ok) {
        logCall('submit', String(outcome.status));
        return refuse(`${outcome.error} (field: ${outcome.field})`);
      }
      logCall('submit', 'repeated' in outcome ? 'repeated' : 'queued', outcome.job.id);
      return reply({ job: doorJob(outcome.job), place: outcome.place, ...('repeated' in outcome ? { repeated: true } : {}) });
    },
  );

  const commands = deps.commands;
  if (commands) {
    server.registerTool(
      'submit_command',
      {
        description:
          "Run a project's own render command (for example `node scripts/render-all.mjs E01`) through the VidTSX render box instead of running it yourself. It runs in the background in the given folder, one heavy job at a time, at low priority; use wait or status to follow it. The user must have turned commands on and listed the folder in the app. A command the user has not approved before, exactly as sent (other arguments count as a new command), waits (waitReason \"approval\") until the user approves it in the app; commands that load code from outside the folder or fetch packages (npx, npm exec, --config elsewhere) are refused; tell the user to answer there. No tool can approve it.",
        inputSchema: {
          folder: z.string().describe('The full path of the project folder the command runs in.'),
          command: z.string().describe('The command line. It runs with no shell: && | ; and > are plain text.'),
          outputPath: z.string().optional().describe('The file the command writes, inside the folder (default: the newest video it wrote there).'),
          requestId: z.string().optional().describe('Send the same id again after a lost reply to get the first job back.'),
        },
      },
      async (args) => {
        const outcome = await submitOnce(args, callerName, await commands(), COMMAND_SUBMIT);
        if (!outcome.ok) {
          logCall('submit_command', String(outcome.status));
          return refuse(`${outcome.error} (field: ${outcome.field})`);
        }
        logCall('submit_command', 'repeated' in outcome ? 'repeated' : 'queued', outcome.job.id);
        return reply({ job: doorJob(outcome.job), place: outcome.place, ...('repeated' in outcome ? { repeated: true } : {}) });
      },
    );
  }

  server.registerTool('status', { description: 'The current state of one render job.', inputSchema: { id: jobId } }, async ({ id }) => {
    const job = JOB_ID.test(id) ? (await deps.queue()).get(id) : null;
    logCall('status', job ? 'ok' : '404', id);
    return job ? reply({ job: doorJob(job) }) : refuse(NO_SUCH_JOB);
  });

  server.registerTool(
    'wait',
    {
      description: `Wait for a job to end (done, error or cancelled). Returns as soon as it ends, or after "seconds" (1 to ${WAIT_MAX_SECONDS}, default ${WAIT_MAX_SECONDS}) with its current state; call again to keep waiting.`,
      inputSchema: { id: jobId, seconds: z.number().int().min(1).max(WAIT_MAX_SECONDS).optional() },
    },
    async ({ id, seconds }, extra) => {
      const queue = await deps.queue();
      if (!JOB_ID.test(id) || !queue.get(id)) {
        logCall('wait', '404', id);
        return refuse(NO_SUCH_JOB);
      }
      const wait = waitForJob(queue, id, (seconds ?? WAIT_MAX_SECONDS) * 1000);
      extra.signal.addEventListener('abort', wait.stop, { once: true });
      const job = await wait.result;
      extra.signal.removeEventListener('abort', wait.stop);
      logCall('wait', job ? job.status : '404', id);
      return job ? reply({ job: doorJob(job), ended: hasEnded(job) }) : refuse('The job was removed from the queue.');
    },
  );

  server.registerTool(
    'cancel',
    { description: 'Cancel a job that was sent from outside the app (waiting or running). Jobs started in the app cannot be cancelled here.', inputSchema: { id: jobId } },
    async ({ id }) => {
      const outcome = cancelOutsideJob(await deps.queue(), id, deps.log);
      logCall('cancel', outcome.ok ? 'cancelled' : String(outcome.status), id);
      return outcome.ok ? reply({ job: doorJob(outcome.job) }) : refuse(outcome.error);
    },
  );

  server.registerTool(
    'list',
    {
      description: `One page of the whole render queue (in-app jobs included), newest first as the Queue screen shows it.`,
      inputSchema: {
        offset: z.number().int().min(0).max(9_999_999).optional(),
        limit: z.number().int().min(1).max(PAGE_MAX).optional().describe(`Default ${PAGE_DEFAULT}.`),
      },
    },
    async ({ offset, limit }) => {
      const o = offset ?? 0;
      const l = limit ?? PAGE_DEFAULT;
      const page = (await deps.queue()).page(o, l);
      logCall('list', 'ok');
      return reply({ jobs: page.jobs.map(doorJob), total: page.total, offset: o, limit: l, paused: page.paused });
    },
  );

  server.registerTool(
    'download',
    {
      description:
        'Where to get the file a finished job rendered. Returns "downloadPath": GET it on the same address as this MCP server, with the same Authorization header (Range requests work), which also works through a tunnel; and "localPath": the file on the computer VidTSX runs on, for a caller on that computer. Only a finished job of this queue has a file.',
      inputSchema: { id: jobId },
    },
    async ({ id }) => {
      const job = JOB_ID.test(id) ? (await deps.queue()).get(id) : null;
      if (!job) {
        logCall('download', '404', id);
        return refuse(NO_SUCH_JOB);
      }
      const found = await finishedFile(job);
      logCall('download', found.ok ? 'ok' : String(found.status), id);
      if (!found.ok) return refuse(found.error);
      return reply({
        id: job.id,
        downloadPath: downloadAddress(job.id),
        fileName: downloadName(found.file),
        contentType: contentTypeOf(found.file),
        size: found.size,
        localPath: found.file,
      });
    },
  );
}
