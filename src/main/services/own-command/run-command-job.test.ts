// Running a command job with a fake launcher: the success and failure
// reports, the log, progress, cancel, and the gate checked again at run time.
import { describe, expect, it, vi } from 'vitest';
import { PassThrough, Writable } from 'stream';
import type { RenderQueueJob } from '../../../shared/ipc/types';
import { cancelCommand, runCommandJob, type CommandJobDeps } from './run-command-job';
import type { LaunchSpec } from './launch-command';
import { COMMANDS_OFF, NOT_APPROVED, type GateResult } from './command-gate';

const job: RenderQueueJob = {
  id: 'j1', kind: 'command', fileName: 'node r.mjs', filePath: 'C:\\p', compositionId: '', outputPath: 'C:\\p', codec: 'h264',
  width: 0, height: 0, fps: 0, status: 'rendering', progress: 0, framesRendered: 0, totalFrames: 0, createdAt: 0,
  command: { folder: 'C:\\p', program: 'node', args: ['r.mjs', 'E01'] }, logPath: 'C:\\logs\\j1.log',
};
const okGate: GateResult = { ok: true, folder: 'C:\\p', programFile: 'C:\\n\\node.exe', approved: true, identity: { folder: 'C:\\p', program: 'C:\\n\\node.exe', lead: ['r.mjs'], script: 'C:\\p\\r.mjs', args: ['r.mjs'] } };

function harness(opts: { lines?: string[]; chunks?: string[]; code?: number | null; gate?: GateResult; found?: { file: string; size: number } | null; hang?: boolean } = {}) {
  const logged: string[] = [];
  const log = new Writable({ write: (c, _e, cb) => (logged.push(String(c)), cb()) });
  const launched: LaunchSpec[] = [];
  const kill = vi.fn();
  let clock = 0;
  const sink = { progress: vi.fn(), encoderResolved: vi.fn(), thumbnailReady: vi.fn() };
  const deps: CommandJobDeps = {
    gate: async () => opts.gate ?? okGate,
    launch: (spec) => {
      launched.push(spec);
      const stdout = new PassThrough();
      const stderr = new PassThrough();
      let end: (c: number | null) => void = () => undefined;
      const exited = new Promise<number | null>((r) => (end = r));
      kill.mockImplementation(() => end(null));
      setTimeout(() => {
        for (const l of opts.lines ?? []) stdout.write(`${l}\n`);
        for (const c of opts.chunks ?? []) stdout.write(c);
        stderr.write('warn line\n');
        clock = 65_000;
        if (!opts.hang) setTimeout(() => end(opts.code ?? 0), 5);
      }, 5);
      return { stdout, stderr, exited, kill };
    },
    openLog: () => log,
    findOutput: async () => (opts.found === undefined ? { file: 'C:\\p\\out\\e01.mp4', size: 4321 } : opts.found),
    declaredOutput: async () => null,
    fileTime: async () => null,
    totalCores: 8,
    now: () => clock,
  };
  return { deps, logged, launched, kill, sink };
}

describe('runCommandJob', () => {
  it('runs in its folder with the slot core share and reports the file, size and time', async () => {
    const h = harness({ lines: ['Rendered 40%', 'Rendered 100%'] });
    const out = await runCommandJob(job, h.sink, () => false, 3, h.deps);
    expect(h.launched[0]).toEqual({ programFile: 'C:\\n\\node.exe', args: ['r.mjs', 'E01'], cwd: 'C:\\p', cores: 3, totalCores: 8 });
    expect(out).toEqual({ success: true, outputPath: 'C:\\p\\out\\e01.mp4', fileSize: 4321, message: 'Took 1 min 5 s.' });
    expect(h.sink.progress).toHaveBeenCalledWith(40, 'rendering');
    expect(h.logged.join('')).toContain('Rendered 100%');
    expect(h.logged.join('')).toContain('warn line');
  });

  it('on failure returns the exit code and the last 50 lines of the log', async () => {
    const lines = Array.from({ length: 80 }, (_, i) => `line ${i}`);
    const h = harness({ lines, code: 3 });
    const out = await runCommandJob(job, h.sink, () => false, 1, h.deps);
    expect(out.success).toBe(false);
    expect(out.error).toBe('The command ended with exit code 3.');
    const tail = (out.message ?? '').split('\n');
    expect(tail).toHaveLength(50);
    expect(tail[0]).toBe('line 31');
    expect(tail[49]).toBe('warn line');
    expect(h.logged.join('')).toContain('line 0');
  });

  it('stops the log file at its limit with a note, while the job still ends normally (T130)', async () => {
    const limit = 64 * 1024;
    // One endless line (2 MB, no line break) ...
    const endless = harness({ chunks: Array.from({ length: 32 }, () => 'x'.repeat(64 * 1024)), code: 2 });
    endless.deps.maxLogBytes = limit;
    const a = await runCommandJob(job, endless.sink, () => false, 1, endless.deps);
    expect(a).toMatchObject({ success: false, error: 'The command ended with exit code 2.' });
    const logA = endless.logged.join('');
    expect(logA.length).toBeLessThan(limit + 1024);
    expect(logA).toContain('the log stops here');
    expect(logA).toContain('# ended with exit code 2');
    expect((a.message ?? '').length).toBeLessThan(10 * 1024);
    // ... and many short lines: the run still reports its output file.
    const many = harness({ lines: Array.from({ length: 20_000 }, (_, i) => `frame ${i} Rendered ${i % 100}%`) });
    many.deps.maxLogBytes = limit;
    const b = await runCommandJob(job, many.sink, () => false, 1, many.deps);
    expect(b).toMatchObject({ success: true, outputPath: 'C:\\p\\out\\e01.mp4' });
    const logB = many.logged.join('');
    expect(logB.length).toBeLessThan(limit + 1024);
    expect(logB).toContain('the log stops here');
    expect(logB).toContain('# ended with exit code 0');
    expect(many.sink.progress).toHaveBeenCalledWith(99, 'rendering');
  });

  it('cancel ends the process tree and the job reads as cancelled', async () => {
    const h = harness({ hang: true });
    let cancelled = false;
    const running = runCommandJob(job, h.sink, () => cancelled, 1, h.deps);
    await new Promise((r) => setTimeout(r, 20));
    cancelled = true;
    expect(cancelCommand('j1')).toBe(true);
    expect(h.kill).toHaveBeenCalled();
    expect(await running).toMatchObject({ success: false, error: 'Cancelled' });
    expect(cancelCommand('j1')).toBe(false);
  });

  it('checks the gate again at run time and runs nothing when it fails', async () => {
    const off = harness({ gate: { ok: false, status: 403, field: 'command', error: COMMANDS_OFF } });
    expect(await runCommandJob(job, off.sink, () => false, 1, off.deps)).toEqual({ success: false, error: COMMANDS_OFF });
    const unapproved = harness({ gate: { ...okGate, approved: false } });
    expect(await runCommandJob(job, unapproved.sink, () => false, 1, unapproved.deps)).toEqual({ success: false, error: NOT_APPROVED });
    expect(off.launched).toHaveLength(0);
    expect(unapproved.launched).toHaveLength(0);
  });

  it('a declared output that is missing fails the job; none found is still a success with a note', async () => {
    const declared = harness();
    const withOutput = { ...job, command: { ...job.command!, output: 'C:\\p\\out.mp4' } };
    expect(await runCommandJob(withOutput, declared.sink, () => false, 1, declared.deps)).toMatchObject({ success: false, error: 'The command ended without writing "C:\\p\\out.mp4" during this run.' });
    const none = harness({ found: null });
    expect(await runCommandJob(job, none.sink, () => false, 1, none.deps)).toMatchObject({ success: true, message: 'Took 1 min 5 s. No new video file was found in its folder.' });
  });
});
