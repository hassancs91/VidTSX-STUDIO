// App test for own-command jobs (T36): a throwaway folder holds a small
// Remotion project (its node_modules is a junction to the app's own) and a
// render script I wrote. Through the door: refused while commands are off,
// for a folder not on the list and for a path climbing out of it; an
// approved command runs in its folder beside an in-app render, waits for the
// heavy limit, gets && | ; and backticks as plain text, and reports its file,
// size and time; a failing one returns its exit code and the end of its log;
// cancel ends its whole process tree. Starts the BUILT app on its own
// throwaway profile. The approved list is seeded (the approval itself: own-command-approval.spec.ts);
// an approval binds the whole command (T128/T129), so each line run here is seeded.
import { test, expect } from '@playwright/test';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, symlinkSync, unlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { launch, mainWindow, closeApp, callApi, openQueue, row, ROOT } from './helpers/app';
import { doorCall, openDoor, testPort } from './helpers/door';

const ENTRY = `import React from 'react';
import { registerRoot, Composition, AbsoluteFill, useCurrentFrame } from 'remotion';
const Comp = () => <AbsoluteFill style={{ background: '#234', color: 'white', fontSize: 40 }}>{useCurrentFrame()}</AbsoluteFill>;
const Root = () => <Composition id="own" component={Comp} width={160} height={90} fps={15} durationInFrames={15} />;
registerRoot(Root);
`;
const SCRIPT = `import path from 'node:path';
import fs from 'node:fs';
import { spawn } from 'node:child_process';
const [name] = process.argv.slice(2);
console.log('ARGS ' + JSON.stringify(process.argv.slice(2)));
if (name === 'FAIL') {
  for (let i = 0; i < 60; i++) console.log('fail line ' + i);
  process.exit(3);
} else if (name === 'HANG') {
  const code = "require('fs').writeFileSync('prio.txt', String(require('os').getPriority())); setInterval(() => {}, 1000)";
  const c = spawn(process.execPath, ['-e', code], { stdio: 'ignore' });
  fs.writeFileSync('grandchild.pid', String(c.pid));
  setInterval(() => {}, 1000);
} else {
  const { bundle } = await import('@remotion/bundler');
  const { renderMedia, selectComposition } = await import('@remotion/renderer');
  const serveUrl = await bundle({ entryPoint: path.resolve('src/index.jsx'), enableCaching: false });
  const composition = await selectComposition({ serveUrl, id: 'own' });
  await renderMedia({ composition, serveUrl, codec: 'h264', outputLocation: path.resolve('out', name + '.mp4'), onProgress: ({ progress }) => console.log('Rendered ' + Math.round(progress * 100) + '%') });
}
`;
const SHOT = `import React from 'react';
import { AbsoluteFill, useCurrentFrame } from 'remotion';
export const compositionConfig = { id: 'beside', width: 640, height: 360, fps: 30, durationInFrames: 240 };
export default () => <AbsoluteFill style={{ backgroundColor: '#331', color: 'white', fontSize: 60 }}>{useCurrentFrame()}</AbsoluteFill>;
`;

interface Job { id: string; state: string; kind?: string; command?: string; folder?: string; outputFile: string; fileSize?: number; error?: string; logTail?: string; note?: string; waitReason?: string }

const alive = (pid: number) => {
  try {
    process.kill(pid, 0);
    return true;
  } catch {
    return false;
  }
};

test('a project\'s own render command runs through the box', async () => {
  test.setTimeout(420_000);
  const profile = mkdtempSync(join(tmpdir(), 'vidtsx-own-command-'));
  const proj = join(profile, 'proj');
  mkdirSync(join(proj, 'src'), { recursive: true });
  writeFileSync(join(proj, 'src', 'index.jsx'), ENTRY);
  writeFileSync(join(proj, 'render.mjs'), SCRIPT);
  writeFileSync(join(proj, 'package.json'), '{ "type": "module" }');
  const modules = join(proj, 'node_modules');
  symlinkSync(join(ROOT, 'node_modules'), modules, 'junction');
  writeFileSync(join(profile, 'beside.tsx'), SHOT);
  const real = realpathSync(proj);
  const node = process.execPath;
  const approvals = join(profile, 'approvals.json');
  const seeded = (rest: string[], id: string) => ({ id, approvedAt: 1, folder: real, program: node, lead: ['render.mjs'], script: join(real, 'render.mjs'), args: ['render.mjs', ...rest] });
  writeFileSync(approvals, JSON.stringify([
    seeded(['E01', '&&', 'echo', 'hacked', '|', 'more', ';', '`whoami`'], 'seed1'),
    seeded(['FAIL'], 'seed2'),
    seeded(['HANG'], 'seed3'),
  ]));
  const app = await launch(profile, { VIDTSX_E2E_COMMAND_APPROVALS: approvals });
  const cmd = (rest: string) => `"${node}" render.mjs ${rest}`;
  try {
    const page = await mainWindow(app);
    const port = await testPort();
    const token = await openDoor(page, port);
    const submit = (body: Record<string, unknown>) => doorCall(port, '/v1/commands', { token, body });
    const status = async (id: string) => (await doorCall(port, `/v1/renders/${id}`, { token })).json<{ job: Job }>().job;
    const settle = async (id: string, timeout = 240_000): Promise<Job> => {
      let last = await status(id);
      await expect.poll(async () => (last = await status(id)).state, { timeout, intervals: [1000] }).toMatch(/done|error|cancelled/);
      return last;
    };

    // Off by default: refused, nothing queued.
    expect((await submit({ folder: proj, command: cmd('E01') })).status).toBe(403);
    expect((await callApi<{ success: boolean }>(page, 'ownCommandsSet', { enabled: true })).success).toBe(true);
    // On, but the folder list starts empty.
    expect((await submit({ folder: proj, command: cmd('E01') })).status).toBe(403);
    expect((await callApi<{ success: boolean }>(page, 'ownCommandsSet', { folders: [proj] })).success).toBe(true);
    expect((await submit({ folder: `${proj}\\..\\..`, command: cmd('E01') })).status).toBe(403);
    expect((await submit({ folder: profile, command: cmd('E01') })).status).toBe(403);
    // Not approved yet: it waits for the user's answer (T37); here the answer is no.
    const unapproved = await submit({ folder: proj, command: `"${node}" other.mjs` });
    expect(unapproved.status).toBe(202);
    const asked = unapproved.json<{ job: Job }>().job;
    expect(asked).toMatchObject({ state: 'queued', waitReason: 'approval' });
    expect((await callApi<{ success: boolean }>(page, 'ownCommandsDeny', { id: asked.id })).success).toBe(true);

    // Beside an in-app render, with one heavy render at once: the command waits for the limit.
    expect((await callApi<{ success: boolean }>(page, 'renderQueueLimitsSet', { heavyAtOnce: 1 })).success).toBe(true);
    const inApp = await callApi<{ success: boolean; job?: { id: string } }>(page, 'renderQueueSubmit', {
      filePath: join(profile, 'beside.tsx'), fileName: 'beside.tsx', compositionId: 'beside', codec: 'h264', width: 640, height: 360, fps: 30,
      crf: 28, muted: true, scale: 1, everyNthFrame: 1, numberOfGifLoops: null, transparent: false, cpuUsage: null,
      gpuBackend: 'swangle', hardwareAcceleration: 'disable', outputPath: join(profile, 'beside.mp4'),
    });
    expect(inApp.success).toBe(true);
    const sent = await submit({ folder: proj, command: cmd('E01 && echo hacked | more ; `whoami`') });
    expect(sent.status).toBe(202);
    const job = sent.json<{ job: Job }>().job;
    expect(job.kind).toBe('command');
    expect(job.command).toContain('render.mjs E01 && echo hacked | more ; `whoami`');
    expect((await status(job.id))).toMatchObject({ state: 'queued', waitReason: 'limit' });

    // It shows on the Queue screen with its command line.
    await openQueue(page);
    await expect(row(page, job.id)).toContainText('render.mjs E01 && echo hacked | more ; `whoami`');

    const done = await settle(job.id);
    expect(done.error).toBeUndefined();
    expect(done.state).toBe('done');
    expect(done.outputFile).toBe('E01.mp4');
    expect(done.fileSize).toBeGreaterThan(1000);
    expect(done.note).toMatch(/^Took \d+/);
    expect(existsSync(join(proj, 'out', 'E01.mp4'))).toBe(true);
    // No shell: the operators reached the script as plain arguments.
    const log = readFileSync(join(profile, 'render-queue', 'command-logs', `${job.id}.log`), 'utf8');
    expect(log).toContain('ARGS ["E01","&&","echo","hacked","|","more",";","`whoami`"]');
    expect(log).toContain('Rendered 100%');
    await expect(row(page, job.id).locator('[data-command-log]')).toBeVisible();
    expect((await callApi<{ success: boolean }>(page, 'renderQueueOpenLog', { id: 'no-such-job' })).success).toBe(false);

    // A failing command: exit code and the last 50 lines.
    const failed = await settle((await submit({ folder: proj, command: cmd('FAIL') })).json<{ job: Job }>().job.id);
    expect(failed).toMatchObject({ state: 'error', error: 'The command ended with exit code 3.' });
    const tail = (failed.logTail ?? '').split('\n');
    expect(tail).toHaveLength(50);
    expect(tail[tail.length - 1]).toBe('fail line 59');

    // Cancel ends the whole tree; what it started ran at below-normal priority.
    const hang = (await submit({ folder: proj, command: cmd('HANG') })).json<{ job: Job }>().job;
    const pidFile = join(proj, 'grandchild.pid');
    await expect.poll(() => existsSync(pidFile) && existsSync(join(proj, 'prio.txt')), { timeout: 60_000 }).toBe(true);
    const grandchild = Number(readFileSync(pidFile, 'utf8'));
    expect(readFileSync(join(proj, 'prio.txt'), 'utf8')).toBe('10');
    expect(alive(grandchild)).toBe(true);
    expect((await doorCall(port, `/v1/renders/${hang.id}/cancel`, { token, method: 'POST' })).status).toBe(200);
    await expect.poll(() => alive(grandchild), { timeout: 15_000 }).toBe(false);
    expect((await status(hang.id)).state).toBe('cancelled');
    await settle(inApp.job?.id ?? '');
  } finally {
    await closeApp(app);
    unlinkSync(modules); // The junction itself, never the app's node_modules.
    rmSync(profile, { recursive: true, force: true });
  }
});

