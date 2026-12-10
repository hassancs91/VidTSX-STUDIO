import { describe, expect, it } from 'vitest';
import type { EngineDownloadSnapshot, EngineInstallStatus } from './engine-install';
import type { EngineRowStatus } from './engine-row';
import { runtimeRowView, stepEngineTableInstall, type EngineTableStep } from './runtime-table';

const CUDA: EngineRowStatus = {
  installed: false,
  outdated: false,
  build: 'cuda12',
  downloadBytes: 1000,
  builds: [
    { id: 'cuda12', label: 'CUDA 12', downloadBytes: 1000 },
    { id: 'vulkan', label: 'Vulkan', downloadBytes: 30 },
  ],
};

function event(
  status: string,
  percent: number,
  part: number,
  parts: number,
  build = 'cuda12',
  extra: Partial<EngineDownloadSnapshot> = {},
): EngineDownloadSnapshot {
  return {
    id: `sdcli-${build}-${part}`,
    status,
    percent,
    speedBps: 2_000_000,
    etaSeconds: 10,
    metadata: { type: 'sdcli-binary', build, part: String(part), parts: String(parts) },
    ...extra,
  };
}

/** Feeds the events in order, as the hook does, and returns every step. */
function run(events: EngineDownloadSnapshot[], pending: boolean, status: EngineRowStatus | null = null): EngineTableStep[] {
  let prev: EngineInstallStatus | null = null;
  return events.map((e) => {
    const step = stepEngineTableInstall(prev, e, { status, pending });
    prev = step.install;
    return step;
  });
}

describe('stepEngineTableInstall — the Overview row of the image / video engine', () => {
  const twoParts = [
    event('queued', 0, 1, 2),
    event('downloading', 50, 1, 2),
    event('extracting', 100, 1, 2),
    event('completed', 100, 1, 2),
    event('queued', 0, 2, 2),
    event('downloading', 10, 2, 2),
    event('downloading', 90, 2, 2),
    event('extracting', 100, 2, 2),
  ];

  it('keeps one bar across the two downloads: never empty, never backwards', () => {
    const steps = run(twoParts, true);
    const percents = steps.map((s) => s.progress?.percent);
    expect(percents.every((p) => typeof p === 'number')).toBe(true);
    const numbers = percents as number[];
    numbers.forEach((p, i) => {
      if (i > 0) expect(p).toBeGreaterThanOrEqual(numbers[i - 1]);
    });
    // The first download ends near the middle of the bar, not at its end.
    expect(numbers[3]).toBeLessThan(100);
    expect(steps.every((s) => !s.refresh)).toBe(true);
  });

  it('names the part under the bar', () => {
    const steps = run(twoParts, true);
    expect(steps[1].progress?.label).toMatch(/^Downloading part 1 of 2 · \d+%/);
    expect(steps[2].progress?.label).toBe('Extracting part 1 of 2…');
    expect(steps[6].progress?.label).toMatch(/^Downloading part 2 of 2 · \d+%/);
  });

  it('gives each part an equal share when the build size is unknown', () => {
    const [step] = run([event('downloading', 50, 1, 2)], true);
    expect(step.progress?.percent).toBeCloseTo(25, 5);
  });

  it('weighs the parts by bytes when the engine status lists the build size', () => {
    const [step] = run([event('downloading', 50, 1, 2, 'cuda12', { downloadedBytes: 50, totalBytes: 100 })], true, CUDA);
    expect(step.progress?.percent).toBeLessThan(25);
  });

  it('shows "Finishing…" at 100 after the last download while this window waits for its install call', () => {
    const steps = run([...twoParts, event('completed', 100, 2, 2)], true);
    const last = steps[steps.length - 1];
    expect(last.progress).toEqual({ percent: 100, label: 'Finishing…' });
    expect(last.refresh).toBe(false);
  });

  it('ends the bar and asks for a fresh read when another window ran the install', () => {
    const steps = run([...twoParts, event('completed', 100, 2, 2)], false);
    const last = steps[steps.length - 1];
    expect(last.progress).toBeNull();
    expect(last.install).toBeNull();
    expect(last.refresh).toBe(true);
    // The end of the FIRST download is not the end of the install.
    expect(steps[3].progress).not.toBeNull();
    expect(steps[3].refresh).toBe(false);
  });

  it('says so when the install moves to the Vulkan build on its own', () => {
    const steps = run([...twoParts, event('completed', 100, 2, 2), event('downloading', 12, 1, 1, 'vulkan')], true, CUDA);
    expect(steps[steps.length - 1].progress?.label).toMatch(/^Switching to the Vulkan build… 12%/);
  });

  it('a single download keeps the plain wording', () => {
    const [step] = run([event('downloading', 42, 1, 1, 'vulkan')], true);
    expect(step.progress?.percent).toBe(42);
    expect(step.progress?.label).toMatch(/^Downloading… 42%/);
  });

  it('reports a failed download and clears the bar', () => {
    const steps = run([event('downloading', 50, 1, 2), event('failed', 50, 1, 2, 'cuda12', { error: 'Network lost' })], true);
    expect(steps[1]).toEqual({ install: null, progress: null, error: 'Network lost', refresh: true });
  });

  it('clears the bar without an error on a cancel', () => {
    const steps = run([event('downloading', 50, 1, 2), event('cancelled', 50, 1, 2)], true);
    expect(steps[1]).toEqual({ install: null, progress: null, refresh: true });
  });
});

describe('runtimeRowView — the badge and the button of an Overview runtime row', () => {
  const engineRow = { id: 'sd-cli', installed: false, downloadLabel: '~976 MB' } as const;

  it('reads "Installing" with no button while an install runs', () => {
    expect(runtimeRowView(engineRow, true, { ...CUDA, outdated: true })).toEqual({ badge: { tone: 'accent', label: 'Installing' } });
  });

  it('reads "Installed" with no install button', () => {
    expect(runtimeRowView({ ...engineRow, installed: true }, false, { ...CUDA, installed: true })).toEqual({
      badge: { tone: 'success', label: 'Installed' },
    });
  });

  it('words an engine from an older release as an update, not as "Not installed"', () => {
    expect(runtimeRowView(engineRow, false, { ...CUDA, outdated: true })).toEqual({
      badge: { tone: 'warn', label: 'Update available' },
      action: 'Update · ~976 MB',
    });
  });

  it('keeps "Not installed" + Install for an engine that is simply missing', () => {
    expect(runtimeRowView(engineRow, false, CUDA)).toEqual({
      badge: { tone: 'neutral', label: 'Not installed' },
      action: 'Install · ~976 MB',
    });
    expect(runtimeRowView(engineRow, false, null).action).toBe('Install · ~976 MB');
    expect(runtimeRowView(engineRow, false).badge.label).toBe('Not installed');
  });

  it('never applies the engine status to another runtime', () => {
    const view = runtimeRowView({ id: 'whisper-cpp', installed: false, downloadLabel: '~12 MB' }, false, { ...CUDA, outdated: true });
    expect(view).toEqual({ badge: { tone: 'neutral', label: 'Not installed' }, action: 'Install · ~12 MB' });
  });

  it('drops the size when main sends none', () => {
    expect(runtimeRowView({ ...engineRow, downloadLabel: '' }, false, CUDA).action).toBe('Install');
    expect(runtimeRowView({ ...engineRow, downloadLabel: '' }, false, { ...CUDA, outdated: true }).action).toBe('Update');
  });
});
