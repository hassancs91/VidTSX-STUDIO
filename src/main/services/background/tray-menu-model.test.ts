import { describe, expect, it } from 'vitest';
import { buildTrayModel, countQueue, queueStatusText } from './tray-menu-model';

const jobs = (...statuses: string[]) => statuses.map((status) => ({ status })) as Parameters<typeof countQueue>[0];

describe('tray menu model', () => {
  it('counts running and waiting jobs, ignoring finished ones', () => {
    expect(countQueue(jobs('rendering', 'queued', 'queued', 'done', 'error', 'cancelled'), false)).toEqual({ running: 1, waiting: 2, paused: false });
  });

  it('says what the queue is doing', () => {
    expect(queueStatusText({ running: 0, waiting: 0, paused: false })).toBe('Nothing rendering');
    expect(queueStatusText({ running: 1, waiting: 2, paused: false })).toBe('1 rendering, 2 waiting');
    expect(queueStatusText({ running: 0, waiting: 3, paused: true })).toBe('Queue paused · 3 waiting');
    expect(queueStatusText({ running: 0, waiting: 0, paused: true })).toBe('Queue paused · Nothing rendering');
  });

  it('offers open, the state, pause and quit; resume while paused', () => {
    const running = buildTrayModel({ running: 2, waiting: 1, paused: false });
    expect(running.tooltip).toBe('VidTSX Studio — 2 rendering, 1 waiting');
    expect(running.entries).toEqual([
      { kind: 'action', id: 'open', label: 'Open VidTSX Studio' },
      { kind: 'separator' },
      { kind: 'status', label: '2 rendering, 1 waiting' },
      { kind: 'action', id: 'pause', label: 'Pause the queue' },
      { kind: 'separator' },
      { kind: 'action', id: 'quit', label: 'Quit VidTSX Studio' },
    ]);
    const paused = buildTrayModel({ running: 0, waiting: 1, paused: true });
    expect(paused.entries).toContainEqual({ kind: 'action', id: 'resume', label: 'Resume the queue' });
    expect(paused.entries.some((e) => e.kind === 'action' && e.id === 'pause')).toBe(false);
  });
});
