// T19: the refusals of Start now, decided from the row alone.
import { describe, expect, it } from 'vitest';
import { APPROVAL_REFUSAL, forceDecision } from './force-rules';
import { canStartNow } from '../../../shared/render-start-now';
import type { RenderQueueJob, RenderQueueJobStatus } from '../../../shared/ipc/types';

function row(status: RenderQueueJobStatus, waitReason?: RenderQueueJob['waitReason']): RenderQueueJob {
  return {
    id: 'a', fileName: 'a.tsx', filePath: 'D:/w/a.tsx', compositionId: 'a', outputPath: 'D:/out/a.mp4', codec: 'h264',
    width: 100, height: 100, fps: 30, status, progress: 0, framesRendered: 0, totalFrames: 0, createdAt: 1, waitReason,
  };
}

describe('Start now rules (T19)', () => {
  it('starts a waiting job, whatever it waits for (limit or a paused queue)', () => {
    expect(forceDecision(row('queued', 'limit'), undefined, false)).toEqual({ kind: 'start' });
    expect(forceDecision(row('queued', 'paused'), undefined, false)).toEqual({ kind: 'start' });
  });

  it('does nothing for a running or finished job', () => {
    for (const s of ['rendering', 'done', 'error', 'cancelled'] as const) {
      expect(forceDecision(row(s), undefined, false)).toEqual({ kind: 'nothing' });
    }
  });

  it('refuses a job waiting for approval, and offers no button for it', () => {
    expect(forceDecision(row('queued', 'approval'), undefined, false)).toEqual({ kind: 'refuse', error: APPROVAL_REFUSAL });
    expect(canStartNow(row('queued', 'approval'))).toBe(false);
    expect(canStartNow(row('queued', 'limit'))).toBe(true);
    expect(canStartNow(row('rendering'))).toBe(false);
  });

  it('refuses while the drive is under the free-space floor, naming the drive', () => {
    const d = forceDecision(row('queued', 'disk'), 'D:', false);
    expect(d.kind).toBe('refuse');
    expect(d.kind === 'refuse' && d.error).toContain('Drive D: is nearly full');
  });

  it('refuses a row whose last engine is still stopping', () => {
    expect(forceDecision(row('queued'), undefined, true).kind).toBe('refuse');
  });
});
