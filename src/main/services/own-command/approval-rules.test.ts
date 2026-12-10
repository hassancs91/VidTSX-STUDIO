import { describe, expect, it } from 'vitest';
import type { RenderQueueJob } from '../../../shared/ipc/types';
import { commandIdentity } from './command-identity';
import type { ApprovedCommand } from './own-command-settings';
import {
  APPROVAL_WAIT_MS, approvalsByFolder, approvalView, askExpired, awaitsAnswer, MAX_APPROVALS,
  TIMED_OUT_ERROR, unansweredRecord, withApproval, withoutApproval,
} from './approval-rules';

const NODE = 'C:\\nodejs\\node.exe';
const job = (extra: Partial<RenderQueueJob> = {}): RenderQueueJob => ({
  id: 'j', kind: 'command', fileName: 'node r.mjs', filePath: 'C:\\p', compositionId: '', outputPath: 'C:\\p', codec: 'h264',
  width: 0, height: 0, fps: 0, status: 'queued', progress: 0, framesRendered: 0, totalFrames: 0, createdAt: 1, approvalAskedAt: 1000, ...extra,
});

describe('the ask and its 24 hours', () => {
  it('a waiting command job with an ask awaits an answer; others do not', () => {
    expect(awaitsAnswer(job())).toBe(true);
    expect(awaitsAnswer(job({ approvalAskedAt: undefined }))).toBe(false);
    expect(awaitsAnswer(job({ status: 'rendering' }))).toBe(false);
    expect(awaitsAnswer(job({ kind: 'render' }))).toBe(false);
  });

  it('times out at 24 hours, not before', () => {
    expect(askExpired(job(), 1000 + APPROVAL_WAIT_MS - 1)).toBe(false);
    expect(askExpired(job(), 1000 + APPROVAL_WAIT_MS)).toBe(true);
    expect(askExpired(job({ approvalAskedAt: undefined }), 1e15)).toBe(false);
  });

  it('a no or a timeout fails the job with the reason and clears the ask', () => {
    expect(unansweredRecord(job(), TIMED_OUT_ERROR, 9)).toMatchObject({ status: 'error', error: TIMED_OUT_ERROR, approvalAskedAt: undefined, completedAt: 9 });
    expect(TIMED_OUT_ERROR).toMatch(/approval timed out/);
  });
});

describe('the stored list', () => {
  const a = commandIdentity('C:\\p', NODE, ['r.mjs', 'E01']);
  it('adds a command once; the same script with other arguments is another approval (T128/T129)', () => {
    const one = withApproval([], a, 5, 'win32');
    expect(one).toHaveLength(1);
    expect(one[0]).toMatchObject({ approvedAt: 5, script: 'C:\\p\\r.mjs' });
    expect(withApproval(one, commandIdentity('C:\\p', NODE, ['.\\r.mjs', 'E01']), 6, 'win32')).toHaveLength(1);
    expect(withApproval(one, commandIdentity('C:\\p', NODE, ['r.mjs', 'E02']), 6, 'win32')).toHaveLength(2);
    expect(withApproval(one, commandIdentity('C:\\q', NODE, ['r.mjs']), 6, 'win32')).toHaveLength(2);
  });

  it('keeps at most MAX_APPROVALS, dropping the oldest', () => {
    let list: ApprovedCommand[] = [];
    for (let i = 0; i <= MAX_APPROVALS; i++) list = withApproval(list, commandIdentity('C:\\p', NODE, [`s${i}.mjs`]), i, 'win32');
    expect(list).toHaveLength(MAX_APPROVALS);
    expect(list[0].approvedAt).toBe(1);
  });

  it('removes by id; an unknown id changes nothing', () => {
    const one = withApproval([], a, 5, 'win32');
    expect(withoutApproval(one, one[0].id)).toEqual([]);
    expect(withoutApproval(one, 'nope')).toBeNull();
  });

  it('shows the whole command (an approval binds it all), grouped by folder', () => {
    const list = [
      ...withApproval([], a, 1, 'win32'),
      ...withApproval([], commandIdentity('C:\\a', NODE, ['-e', 'console.log(1)']), 2, 'win32'),
    ];
    expect(approvalView(list[0])).toMatchObject({ command: 'node r.mjs E01', exact: true });
    expect(approvalView(list[1])).toMatchObject({ command: 'node -e console.log(1)', exact: true });
    expect(approvalsByFolder(list).map((g) => g.folder)).toEqual(['C:\\a', 'C:\\p']);
  });
});
