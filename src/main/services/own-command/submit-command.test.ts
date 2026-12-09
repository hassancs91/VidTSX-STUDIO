// The command submit's refusals and its queued job, with the real gate over a
// throwaway folder and in-memory settings (the HTTP route on top: commands.test.ts).
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { mkdirSync, mkdtempSync, realpathSync, rmSync } from 'fs';
import os from 'os';
import path from 'path';
import { fakeDoorQueue } from '../door/fake-door-queue';
import { checkCommand, COMMANDS_OFF } from './command-gate';
import { commandIdentity } from './command-identity';
import { NOT_ALLOWED } from './folder-match';
import type { ApprovedCommand } from './own-command-settings';
import { submitCommand, type CommandSubmitDeps } from './submit-command';
import { shortPathOf } from '../../utils/short-path-for-tests';

let root = '';
let proj = '';
const nodeDir = path.dirname(process.execPath);
const env = { PATH: nodeDir, Path: nodeDir };

function setup(over: { enabled?: boolean; folders?: string[]; approvals?: ApprovedCommand[] } = {}) {
  const fake = fakeDoorQueue();
  const settings = {
    enabled: () => over.enabled ?? true,
    folders: () => over.folders ?? [proj],
    approvals: () => over.approvals ?? [approval(['scripts/render.mjs', '--scale=1', 'E01Short'])],
  };
  const deps: CommandSubmitDeps = {
    queue: fake.queue,
    folders: async () => ({ outside: root, allowed: [] }),
    requests: { find: () => null, save: () => undefined },
    gate: (spec) => checkCommand(spec, { settings, env }),
    logPathFor: (id) => path.join(root, 'logs', `${id}.log`),
    now: () => 1000,
  };
  return { deps, fake };
}

function approval(args: string[]): ApprovedCommand {
  return { id: 'a1', approvedAt: 1, ...commandIdentity(realpathSync.native(proj), process.execPath, args) };
}

beforeAll(() => {
  root = mkdtempSync(path.join(os.tmpdir(), 'vidtsx-cmd-submit-'));
  proj = path.join(root, 'proj');
  mkdirSync(path.join(proj, 'scripts'), { recursive: true });
  mkdirSync(path.join(root, 'elsewhere'));
});
afterAll(() => rmSync(root, { recursive: true, force: true }));

const body = (over: Record<string, unknown> = {}) => ({ folder: proj, command: 'node scripts/render.mjs --scale=1 E01Short', ...over });

describe('submitCommand', () => {
  it('queues an approved command as a heavy outside job showing its command line', async () => {
    const { deps } = setup();
    const r = await submitCommand(body(), 'claude', deps);
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.job).toMatchObject({
      kind: 'command',
      source: 'outside',
      callerName: 'claude',
      status: 'queued',
      fileName: 'node scripts/render.mjs --scale=1 E01Short',
      command: { program: 'node', args: ['scripts/render.mjs', '--scale=1', 'E01Short'] },
    });
    expect(r.job.logPath).toBe(path.join(root, 'logs', `${r.job.id}.log`));
  });

  it('is refused with 403 while commands are off (the default)', async () => {
    const { deps, fake } = setup({ enabled: false });
    expect(await submitCommand(body(), 'x', deps)).toMatchObject({ ok: false, status: 403, error: COMMANDS_OFF });
    expect(fake.jobs).toHaveLength(0);
  });

  it('is refused with 403 for a folder not on the list, or one reached by climbing with ..', async () => {
    const { deps, fake } = setup();
    expect(await submitCommand(body({ folder: path.join(root, 'elsewhere') }), 'x', deps)).toMatchObject({ status: 403, field: 'folder', error: NOT_ALLOWED });
    expect(await submitCommand(body({ folder: `${proj}\\..\\elsewhere` }), 'x', deps)).toMatchObject({ status: 403, field: 'folder' });
    expect(await submitCommand(body({ folder: `${proj}/scripts/..` }), 'x', deps)).toMatchObject({ status: 403, field: 'folder' });
    expect(fake.jobs).toHaveLength(0);
  });

  it('queues a command new for its folder as "needs approval" (T37), never refused', async () => {
    const { deps, fake } = setup();
    const r = await submitCommand(body({ command: 'node scripts/other.mjs' }), 'x', deps);
    expect(r.ok && r.job).toMatchObject({ status: 'queued', approvalAskedAt: 1000 });
    const inline = await submitCommand(body({ command: 'node -e "require(1)"' }), 'x', deps);
    expect(inline.ok && inline.job.approvalAskedAt).toBe(1000);
    // An approved one carries no ask.
    const known = await submitCommand(body(), 'x', deps);
    expect(known.ok && known.job.approvalAskedAt).toBeUndefined();
    expect(fake.jobs).toHaveLength(3);
  });

  it('refuses bad input with 400 and the field', async () => {
    const { deps } = setup();
    expect(await submitCommand(body({ extra: 1 }), 'x', deps)).toMatchObject({ status: 400, field: 'extra' });
    expect(await submitCommand(body({ command: '' }), 'x', deps)).toMatchObject({ status: 400, field: 'command' });
    expect(await submitCommand(body({ command: 'node "x' }), 'x', deps)).toMatchObject({ status: 400, field: 'command' });
    expect(await submitCommand(body({ command: 'nothere-zz scripts/render.mjs' }), 'x', deps)).toMatchObject({ status: 400, field: 'command' });
    expect(await submitCommand(body({ outputPath: '..\\x.mp4' }), 'x', deps)).toMatchObject({ status: 400, field: 'outputPath' });
    expect(await submitCommand(body({ outputPath: path.join(root, 'x.mp4') }), 'x', deps)).toMatchObject({ status: 400, field: 'outputPath' });
  });

  it('keeps a declared output file inside the folder', async () => {
    const { deps } = setup();
    const r = await submitCommand(body({ outputPath: 'out/e01.mp4' }), 'x', deps);
    expect(r.ok && r.job.outputPath).toBe(path.join(realpathSync.native(proj), 'out', 'e01.mp4'));
  });

  // T146: GitHub's Windows runner hands out C:\Users\RUNNER~1\... The gate
  // works on real (long) paths, so both spellings of one folder are the same
  // folder: the approval holds, the folder is allowed, the output is inside.
  it('treats the 8.3 short spelling of a folder as that folder (T146)', async (ctx) => {
    const longProj = realpathSync.native(proj);
    const shortProj = shortPathOf(longProj);
    if (!shortProj) return ctx.skip(); // Not Windows, or no 8.3 names on this volume.
    const listedShort = setup({ folders: [shortProj] });
    const a = await submitCommand(body({ folder: longProj, outputPath: path.join(shortProj, 'out', 'a.mp4') }), 'x', listedShort.deps);
    expect(a.ok && a.job).toMatchObject({ filePath: longProj, outputPath: path.join(longProj, 'out', 'a.mp4') });
    expect(a.ok && a.job.approvalAskedAt).toBeUndefined();
    const listedLong = setup({ folders: [longProj] });
    const b = await submitCommand(body({ folder: shortProj }), 'x', listedLong.deps);
    expect(b.ok && b.job).toMatchObject({ filePath: longProj, status: 'queued' });
    expect(b.ok && b.job.approvalAskedAt).toBeUndefined();
    // Still refused: the short spelling of a folder that is not on the list.
    const other = shortPathOf(realpathSync.native(path.join(root, 'elsewhere')));
    if (other) expect(await submitCommand(body({ folder: other }), 'x', listedLong.deps)).toMatchObject({ status: 403, field: 'folder' });
  });
});
