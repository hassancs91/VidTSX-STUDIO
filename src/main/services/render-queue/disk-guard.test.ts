// T16: which waiting jobs a nearly full drive holds back, per drive, with one
// read per drive, and an unreadable drive never holding a job back.
import { describe, expect, it, vi } from 'vitest';
import { DiskGuard, driveOf } from './disk-guard';
import type { RenderQueueJob } from '../../../shared/ipc/types';

const GB = 1024 ** 3;

function job(id: string, outputPath: string, status: RenderQueueJob['status'] = 'queued'): RenderQueueJob {
  return {
    id, fileName: 'a.tsx', filePath: 'D:/w/a.tsx', compositionId: 'a', outputPath, codec: 'h264', width: 1, height: 1,
    fps: 30, status, progress: 0, framesRendered: 0, totalFrames: 0, createdAt: 1,
  };
}

describe('driveOf', () => {
  it('names the drive a path writes to', () => {
    expect(driveOf('D:\\out\\a.mp4')).toBe('D:');
    expect(driveOf('d:/out/a.mp4')).toBe('D:');
    expect(driveOf('\\\\nas\\videos\\a.mp4')).toBe('\\\\nas\\videos');
    expect(driveOf('/Users/me/Movies/a.mp4')).toBe('/');
  });
});

describe('DiskGuard', () => {
  it('holds a job whose drive is under the floor and names the drive', () => {
    const guard = new DiskGuard(() => 2 * GB);
    expect(guard.heldJobs([job('a', 'D:/o/a.mp4')], 5)).toEqual(new Map([['a', 'D:']]));
  });

  it('lets a job on another drive with enough space through', () => {
    const free: Record<string, number> = { 'D:': 1 * GB, 'C:': 50 * GB };
    const guard = new DiskGuard((d) => free[d]);
    const held = guard.heldJobs([job('d', 'D:/o/a.mp4'), job('c', 'C:/o/b.mp4')], 5);
    expect([...held]).toEqual([['d', 'D:']]);
  });

  it('reads each drive once per look and ignores jobs that are not waiting', () => {
    const read = vi.fn(() => 10 * GB);
    const guard = new DiskGuard(read);
    guard.heldJobs([job('a', 'D:/a.mp4'), job('b', 'D:/b.mp4'), job('r', 'E:/r.mp4', 'rendering')], 5);
    expect(read).toHaveBeenCalledTimes(1);
    expect(read).toHaveBeenCalledWith('D:');
  });

  it('holds nothing with a floor of 0', () => {
    const read = vi.fn(() => 0);
    expect(new DiskGuard(read).heldJobs([job('a', 'D:/a.mp4')], 0).size).toBe(0);
    expect(read).not.toHaveBeenCalled();
  });

  it('lets the job start and logs once when the free space cannot be read', () => {
    const log = { error: vi.fn() };
    const failing = new DiskGuard(() => {
      throw new Error('EPERM');
    }, log);
    expect(failing.heldJobs([job('a', 'Q:/a.mp4')], 5).size).toBe(0);
    expect(failing.heldJobs([job('a', 'Q:/a.mp4')], 5).size).toBe(0);
    expect(log.error).toHaveBeenCalledTimes(1);
    expect(log.error.mock.calls[0][2]).toEqual({ drive: 'Q:', jobId: 'a' });

    const nullLog = { error: vi.fn() };
    expect(new DiskGuard(() => null, nullLog).heldJobs([job('b', 'Q:/b.mp4')], 5).size).toBe(0);
    expect(nullLog.error).toHaveBeenCalledTimes(1);
  });
});
