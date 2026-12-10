// T37: yes, no, the timeout and removal, over the real gate (a throwaway
// folder), the real scheduler (in-memory store) and in-memory settings.
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { mkdirSync, mkdtempSync, realpathSync, rmSync } from 'fs';
import os from 'os';
import path from 'path';
import { RenderQueueScheduler } from '../render-queue/scheduler';
import { memoryJobStore } from '../render-queue/memory-job-store';
import type { RenderQueueJob } from '../../../shared/ipc/types';
import { checkCommand, COMMANDS_OFF } from './command-gate';
import type { ApprovedCommand } from './own-command-settings';
import { createApprovalService } from './approvals';
import { APPROVAL_WAIT_MS, DENIED_ERROR, NOT_WAITING, TIMED_OUT_ERROR } from './approval-rules';
import { splitCommandLine } from './command-line';

let root = '';
let proj = '';
let other = '';
const nodeDir = path.dirname(process.execPath);
const env = { PATH: nodeDir, Path: nodeDir };

beforeAll(() => {
  root = mkdtempSync(path.join(os.tmpdir(), 'vidtsx-approvals-'));
  proj = path.join(root, 'proj');
  other = path.join(root, 'other');
  mkdirSync(proj);
  mkdirSync(other);
});
afterAll(() => rmSync(root, { recursive: true, force: true }));

function harness() {
  const clock = { now: 1000 };
  const store: { list: ApprovedCommand[]; enabled: boolean } = { list: [], enabled: true };
  const started: string[] = [];
  const queue = new RenderQueueScheduler({
    store: memoryJobStore(),
    emit: { changed: vi.fn(), progress: vi.fn(), complete: vi.fn(), thumbnail: vi.fn() },
    run: (j) => {
      started.push(j.id);
      return new Promise(() => undefined);
    },
    cancelEngine: () => true,
    freshOutputPath: async (j) => j.outputPath,
    limits: () => ({ heavyAtOnce: 5, coresFree: 0, lightAtOnce: 1, diskFloorGb: 0 }),
    later: () => undefined,
    now: () => clock.now,
  });
  const settings = { enabled: () => store.enabled, folders: () => [proj, other], approvals: () => store.list };
  const service = createApprovalService({
    queue,
    gate: (job) => checkCommand(job.command ?? { folder: '', program: '', args: [] }, { settings, env }),
    settings: { approvals: () => store.list, saveApprovals: (l) => { store.list = l; } },
    now: () => clock.now,
    log: { info: vi.fn() },
  });
  let n = 0;
  /** Submit as the door does: an unknown command waits with an ask. */
  const submit = async (folder: string, line: string): Promise<string> => {
    const split = splitCommandLine(line);
    if (!split.ok) throw new Error(split.error);
    const [program, ...args] = split.argv;
    const gate = await checkCommand({ folder, program, args }, { settings, env });
    if (!gate.ok) throw new Error(gate.error);
    const id = `j${++n}`;
    const job: RenderQueueJob = {
      id, kind: 'command', fileName: line, filePath: gate.folder, compositionId: '', outputPath: gate.folder, codec: 'h264',
      width: 0, height: 0, fps: 0, status: 'queued', progress: 0, framesRendered: 0, totalFrames: 0, createdAt: clock.now,
      command: { folder: gate.folder, program, args }, ...(gate.approved ? {} : { approvalAskedAt: clock.now }),
    };
    queue.submit(job);
    return id;
  };
  return { queue, service, store, started, submit, clock };
}

describe('approving a command once (T37)', () => {
  it('a new command waits; yes runs it and stores it; the same command then runs without asking, other arguments ask again (T128/T129)', async () => {
    const h = harness();
    const first = await h.submit(proj, 'node scripts/render.mjs E01');
    expect(h.started).toEqual([]);
    expect(h.service.asks()).toMatchObject([{ jobId: first, command: 'node scripts/render.mjs E01', expiresAt: 1000 + APPROVAL_WAIT_MS }]);
    expect(await h.service.approve(first)).toEqual({ ok: true });
    expect(h.started).toEqual([first]);
    expect(h.store.list).toHaveLength(1);
    const second = await h.submit(proj, 'node scripts/render.mjs E01');
    expect(h.queue.get(second)?.approvalAskedAt).toBeUndefined();
    expect(h.started).toContain(second);
    const third = await h.submit(proj, 'node scripts/render.mjs E02 --scale=2');
    expect(h.queue.get(third)?.waitReason).toBe('approval');
  });

  it('a yes also starts other waiting asks it covers, not ones it does not', async () => {
    const h = harness();
    const a = await h.submit(proj, 'node r.mjs A');
    const b = await h.submit(proj, 'node ./r.mjs A');
    const c = await h.submit(proj, 'node other.mjs');
    const d = await h.submit(proj, 'node r.mjs B');
    await h.service.approve(a);
    expect(h.started).toEqual([a, b]);
    expect(h.queue.get(c)?.waitReason).toBe('approval');
    expect(h.queue.get(d)?.waitReason).toBe('approval');
  });

  it('the same script in another folder asks again; inline code asks again unless exactly the same', async () => {
    const h = harness();
    await h.service.approve(await h.submit(proj, 'node r.mjs'));
    expect(h.queue.get(await h.submit(other, 'node r.mjs'))?.waitReason).toBe('approval');
    const inline = await h.submit(proj, 'node -e "console.log(1)"');
    await h.service.approve(inline);
    expect(h.queue.get(await h.submit(proj, 'node -e "console.log(1)"'))?.approvalAskedAt).toBeUndefined();
    expect(h.queue.get(await h.submit(proj, 'node -e "console.log(2)"'))?.waitReason).toBe('approval');
  });

  it('no fails the job with "not approved" and stores nothing', async () => {
    const h = harness();
    const id = await h.submit(proj, 'node r.mjs');
    expect(h.service.deny(id)).toEqual({ ok: true });
    expect(h.queue.get(id)).toMatchObject({ status: 'error', error: DENIED_ERROR });
    expect(DENIED_ERROR).toMatch(/not approved/);
    expect(h.store.list).toEqual([]);
    expect(h.started).toEqual([]);
    expect(h.service.deny(id)).toEqual({ ok: false, error: NOT_WAITING });
    expect(await h.service.approve(id)).toEqual({ ok: false, error: NOT_WAITING });
  });

  it('a yes after the feature was turned off fails the job with the gate\'s message and stores nothing', async () => {
    const h = harness();
    const id = await h.submit(proj, 'node r.mjs');
    h.store.enabled = false;
    expect(await h.service.approve(id)).toEqual({ ok: false, error: COMMANDS_OFF });
    expect(h.queue.get(id)?.status).toBe('error');
    expect(h.store.list).toEqual([]);
  });

  it('an ask older than 24 hours fails with "approval timed out"; younger ones wait on', async () => {
    const h = harness();
    const old = await h.submit(proj, 'node r.mjs');
    h.clock.now += APPROVAL_WAIT_MS - 10;
    const young = await h.submit(proj, 'node s.mjs');
    h.clock.now += 10;
    expect(h.service.expire()).toBe(1);
    expect(h.queue.get(old)).toMatchObject({ status: 'error', error: TIMED_OUT_ERROR });
    expect(h.queue.get(young)?.waitReason).toBe('approval');
    // A late yes to a timed-out ask is refused too.
    h.clock.now += APPROVAL_WAIT_MS;
    expect(await h.service.approve(young)).toEqual({ ok: false, error: TIMED_OUT_ERROR });
  });

  it('removing an approval makes the next submit ask again', async () => {
    const h = harness();
    await h.service.approve(await h.submit(proj, 'node r.mjs'));
    expect(h.service.remove(h.store.list[0].id)).toEqual({ ok: true });
    expect(h.queue.get(await h.submit(proj, 'node r.mjs'))?.waitReason).toBe('approval');
    expect(h.service.remove('nope').ok).toBe(false);
  });
});
