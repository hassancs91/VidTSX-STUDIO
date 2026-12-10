// T20: a process started inside a queue job is reported with that job's id
// (the real child_process.spawn, wrapped once); outside a job nothing is.
import { describe, expect, it } from 'vitest';
import childProcess from 'child_process';
import { currentJobId, isJobHeld, runInJob, setJobHeld, trackJobSpawns } from './job-context';

const seen: Array<[string, number]> = [];
trackJobSpawns((jobId, pid) => seen.push([jobId, pid]));

function runNode(): Promise<number> {
  return new Promise((resolve, reject) => {
    const child = childProcess.spawn(process.execPath, ['-e', ''], { stdio: 'ignore', env: { ...process.env, ELECTRON_RUN_AS_NODE: '1' } });
    child.on('error', reject);
    child.on('exit', () => resolve(child.pid ?? -1));
  });
}

describe('job context (T20)', () => {
  it('records a spawn made inside a job, across awaits, under that job', async () => {
    const pid = await runInJob('job-1', async () => {
      await new Promise((r) => setTimeout(r, 1));
      expect(currentJobId()).toBe('job-1');
      return runNode();
    });
    expect(seen).toContainEqual(['job-1', pid]);
  });

  it('records nothing for a spawn outside any job', async () => {
    const before = seen.length;
    await runNode();
    expect(seen.length).toBe(before);
    expect(currentJobId()).toBeUndefined();
  });

  it('installs only once', () => {
    expect(trackJobSpawns(() => undefined)).toBe(false);
  });

  it('holds and releases a job', () => {
    setJobHeld('j', true);
    expect(isJobHeld('j')).toBe(true);
    setJobHeld('j', false);
    expect(isJobHeld('j')).toBe(false);
    expect(isJobHeld(undefined)).toBe(false);
  });
});
