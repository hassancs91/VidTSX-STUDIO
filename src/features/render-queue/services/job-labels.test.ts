import { describe, expect, it } from 'vitest';
import { formatLabelOf, laneLabel, priorityOf, sourceLabel, waitReasonLabel } from './job-labels';

describe('formatLabelOf (T112)', () => {
  it('names PNG for a still whatever codec its submit carried', () => {
    expect(formatLabelOf({ kind: 'still', codec: 'h264' })).toBe('PNG');
  });
  it('names the container for a render, and for a job without a kind', () => {
    expect(formatLabelOf({ kind: 'render', codec: 'h264' })).toBe('MP4');
    expect(formatLabelOf({ codec: 'vp9' })).toBe('WebM');
  });
});

describe('job labels (T17)', () => {
  it('names every source, with an outside caller its own name', () => {
    expect(sourceLabel({ source: 'tsx-creator' })).toBe('TSX Creator');
    expect(sourceLabel({ source: 'studio' })).toBe('Studio');
    expect(sourceLabel({ source: 'flow' })).toBe('Flow');
    expect(sourceLabel({ source: 'flow', callerName: 'Interior staging' })).toBe('Flow: Interior staging');
    expect(sourceLabel({ source: 'agent', callerName: 'x' })).toBe('Agent');
    expect(sourceLabel({ source: 'agent' })).toBe('Agent');
    expect(sourceLabel({ source: 'outside', callerName: 'my-script' })).toBe('Outside: my-script');
    expect(sourceLabel({ source: 'outside', callerName: '  ' })).toBe('Outside');
  });

  it('falls back by engine when a row has no source', () => {
    expect(sourceLabel({ exportEngine: 'remotion' })).toBe('Studio');
    expect(sourceLabel({})).toBe('TSX Creator');
  });

  it('says why a job waits, and nothing when it does not', () => {
    expect(waitReasonLabel('limit')).toMatch(/free place/);
    expect(waitReasonLabel('paused')).toMatch(/paused/);
    expect(waitReasonLabel('disk')).toMatch(/nearly full/);
    expect(waitReasonLabel('approval')).toMatch(/approval/);
    expect(waitReasonLabel(undefined)).toBeNull();
    expect(waitReasonLabel('disk', 'D:')).toBe('Waiting for disk space: drive D: is nearly full');
  });

  it('reads an unknown priority as normal', () => {
    expect(priorityOf({ priority: 2 })).toBe(2);
    expect(priorityOf({ priority: 7 })).toBe(1);
    expect(priorityOf({})).toBe(1);
  });

  it('marks stills and probes light, everything else heavy (T15)', () => {
    expect(laneLabel({ kind: 'still' })).toBe('Light');
    expect(laneLabel({ kind: 'probe' })).toBe('Light');
    expect(laneLabel({ kind: 'render' })).toBe('Heavy');
    expect(laneLabel({})).toBe('Heavy');
  });
});
