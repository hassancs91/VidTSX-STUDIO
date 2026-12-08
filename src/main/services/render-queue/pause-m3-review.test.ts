// Review T21 (worker 33): pausing a running render (T20) can leave processes
// suspended behind the app's back, or suspend a process that is not the
// render's.
// 1. process-suspend's Windows call runs one PowerShell loop over the pids.
//    When the LAST pid has ended since the listing (a short-lived ffprobe,
//    conhost or browser helper), its caught Get-Process error leaves $? false
//    and PowerShell exits 1: the call rejects although every live pid WAS
//    suspended. (Measured on this laptop: [live, gone] exits 1, [gone, live]
//    exits 0.)
// 2. The pauser then "undoes" the pause by resuming only the pids it had
//    recorded, and those of the failed call were never recorded: they stay
//    suspended while the screen says "It keeps running", and the stall guard
//    is released for a render that can no longer move.
// 3. A rejected pause clears the scheduler's paused mark even when a newer
//    Pause click (Pause, Resume, Pause in quick succession) set it: the render
//    ends up suspended while the queue thinks it runs (no Resume button, a quit
//    does not resume it).
// 4. A job's process ids are never forgotten when the process ends. Windows
//    reuses ids, so a later Pause can suspend an unrelated program that got a
//    dead render helper's id.
// All are expected failures until their fix tasks land.

import { beforeAll, describe, expect, it } from 'vitest';
import childProcess from 'child_process';
import { createProcessSuspender, type ProcessSuspender } from './process-suspend';
import { createJobPauser, type JobPauser } from './job-pauser';
import { RunningPauses } from './running-pauses';
import { runInJob, trackJobSpawns } from './job-context';

const isWindows = process.platform === 'win32';

// trackJobSpawns installs its spawn hook once per process, so it is installed
// once for this file and routes spawns to the pauser of the current try
// (vitest's --retry runs a test again in the same process: T113).
let spawnPauser: JobPauser | undefined;
beforeAll(() => {
  trackJobSpawns(
    (jobId, pid) => spawnPauser?.noteSpawn(jobId, pid),
    (jobId, pid) => spawnPauser?.noteExit(jobId, pid),
  );
});

function startIdleNode(): childProcess.ChildProcess {
  return childProcess.spawn(process.execPath, ['-e', 'setInterval(() => {}, 1000)'], {
    stdio: 'ignore',
    env: { ...process.env, ELECTRON_RUN_AS_NODE: '1' },
  });
}

describe('review T21: pausing a running render', () => {
  it.runIf(isWindows)('suspending a tree whose last listed process has just ended still reports the live ones it suspended', async () => {
    const child = startIdleNode();
    const pid = child.pid as number;
    // The listing still shows a helper (pid 999_999, under the child) that has since ended.
    const suspender = createProcessSuspender(async () => [
      { pid, ppid: process.pid, name: 'node.exe' },
      { pid: 999_999, ppid: pid, name: 'ffprobe.exe' },
    ]);
    try {
      const now = await suspender.suspendTrees([pid], new Set());
      expect(now).toEqual([pid]);
    } finally {
      await suspender.resume([pid]).catch(() => undefined);
      child.kill();
    }
  }, 20_000);

  it('a pause whose suspend call fails part-way leaves no process suspended', async () => {
    // A suspender that reached pid 10 and then failed on the call as a whole
    // (what process-suspend does when its last pid is gone).
    const suspended = new Set<number>();
    const suspender: ProcessSuspender = {
      async suspendTrees(roots) {
        roots.forEach((p) => suspended.add(p));
        throw new Error('powershell exited with code 1');
      },
      async resume(pids) {
        pids.forEach((p) => suspended.delete(p));
      },
    };
    const pauser = createJobPauser({ suspender });
    pauser.noteSpawn('job', 10);
    await expect(pauser.pause('job')).rejects.toThrow();
    expect(pauser.isPaused('job')).toBe(false);
    expect([...suspended]).toEqual([]);
  });

  it('Pause, Resume, Pause in quick succession with the first suspend failing: the queue and the processes agree', async () => {
    let calls = 0;
    const suspended = new Set<number>();
    const suspender: ProcessSuspender = {
      async suspendTrees(roots, skip) {
        calls += 1;
        await new Promise((r) => setTimeout(r, 5));
        if (calls === 1) throw new Error('access denied');
        const now = roots.filter((p) => !skip.has(p));
        now.forEach((p) => suspended.add(p));
        return now;
      },
      async resume(pids) {
        pids.forEach((p) => suspended.delete(p));
      },
    };
    const pauser = createJobPauser({ suspender });
    pauser.noteSpawn('job', 10);
    const pauses = new RunningPauses({ pauseEngine: (id) => pauser.pause(id), resumeEngine: (id) => pauser.resume(id) }, () => 0);
    const first = pauses.pause('job').catch(() => 'failed');
    const resumed = pauses.resume('job');
    const second = pauses.pause('job');
    await Promise.all([first, resumed, second]);
    // Whatever the outcome, the scheduler's mark must match the processes.
    expect(pauses.isPaused('job')).toBe(suspended.has(10));
    expect(pauses.isPaused('job')).toBe(pauser.isPaused('job'));
  });

  it('a pause never suspends a process id the job used for a process that has already ended', async () => {
    const rootsSeen: number[][] = [];
    const suspender: ProcessSuspender = {
      async suspendTrees(roots) {
        rootsSeen.push([...roots]);
        return [];
      },
      async resume() {},
    };
    const pauser = createJobPauser({ suspender });
    spawnPauser = pauser;
    const endedPid = await runInJob('job', () =>
      new Promise<number>((resolve, reject) => {
        const c = childProcess.spawn(process.execPath, ['-e', ''], { stdio: 'ignore', env: { ...process.env, ELECTRON_RUN_AS_NODE: '1' } });
        c.on('error', reject);
        c.on('exit', () => resolve(c.pid as number));
      }),
    );
    // The helper ended; Windows may hand its id to any other program now.
    await pauser.pause('job');
    expect(rootsSeen.flat()).not.toContain(endedPid);
  }, 20_000);
});
