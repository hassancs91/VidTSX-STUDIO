import { describe, expect, it } from 'vitest';
import {
  describeEngineInstall,
  engineInstallPercent,
  readEnginePart,
  stepEngineInstall,
  type EngineDownloadSnapshot,
  type EngineInstallStatus,
} from './engine-install';

function ev(over: Partial<EngineDownloadSnapshot> = {}): EngineDownloadSnapshot {
  return {
    id: 'sdcli-binary',
    status: 'downloading',
    percent: 0,
    speedBps: 0,
    etaSeconds: -1,
    downloadedBytes: 0,
    totalBytes: 0,
    metadata: { type: 'sdcli-binary', build: 'cuda12', part: '1', parts: '2' },
    ...over,
  };
}

function part2(over: Partial<EngineDownloadSnapshot> = {}): EngineDownloadSnapshot {
  return ev({ id: 'sdcli-runtime', metadata: { type: 'sdcli-binary', build: 'cuda12', part: '2', parts: '2' }, ...over });
}

function shown(over: Partial<EngineInstallStatus> = {}): EngineInstallStatus {
  return { progress: 0, speedBps: 0, etaSeconds: -1, status: 'downloading', error: null, ...over };
}

describe('readEnginePart', () => {
  it('reads the part, the count and the build from the download metadata', () => {
    expect(readEnginePart({ type: 'sdcli-binary', build: 'cuda12', part: '1', parts: '2' })).toEqual({
      part: 1,
      parts: 2,
      build: 'cuda12',
    });
  });

  it('answers null when the metadata does not name a valid part', () => {
    expect(readEnginePart(undefined)).toBeNull();
    expect(readEnginePart({ type: 'sdcli-binary' })).toBeNull();
    expect(readEnginePart({ part: 'x', parts: '2' })).toBeNull();
    expect(readEnginePart({ part: '0', parts: '2' })).toBeNull();
    expect(readEnginePart({ part: '3', parts: '2' })).toBeNull();
  });
});

describe('engineInstallPercent', () => {
  it('is the download percent when there is one download', () => {
    expect(engineInstallPercent({ percent: 42, part: null })).toBe(42);
    expect(engineInstallPercent({ percent: 42, part: { part: 1, parts: 1 } })).toBe(42);
  });

  it('answers null when the percent is not known', () => {
    expect(engineInstallPercent({ percent: -1, part: null })).toBeNull();
  });

  it('weighs two parts by their bytes when the build size is known', () => {
    const one = { part: 1, parts: 2 };
    const two = { part: 2, parts: 2 };
    expect(engineInstallPercent({ percent: 50, downloadedBytes: 100, totalBytes: 200, part: one, buildBytes: 1000 })).toBe(10);
    expect(engineInstallPercent({ percent: 100, downloadedBytes: 200, totalBytes: 200, part: one, buildBytes: 1000 })).toBe(20);
    expect(engineInstallPercent({ percent: 0, downloadedBytes: 0, totalBytes: 800, part: two, buildBytes: 1000 })).toBe(20);
    expect(engineInstallPercent({ percent: 50, downloadedBytes: 400, totalBytes: 800, part: two, buildBytes: 1000 })).toBe(60);
    expect(engineInstallPercent({ percent: 100, downloadedBytes: 800, totalBytes: 800, part: two, buildBytes: 1000 })).toBe(100);
  });

  it('gives each part an equal share when the bytes are not known', () => {
    expect(engineInstallPercent({ percent: 50, part: { part: 1, parts: 2 } })).toBe(25);
    expect(engineInstallPercent({ percent: 50, part: { part: 2, parts: 2 } })).toBe(75);
    expect(engineInstallPercent({ percent: 50, part: { part: 2, parts: 3 } })).toBe(50);
  });

  it('stays inside 0 to 100', () => {
    expect(engineInstallPercent({ percent: 140, part: null })).toBe(100);
    expect(
      engineInstallPercent({ percent: 100, downloadedBytes: 900, totalBytes: 800, part: { part: 2, parts: 2 }, buildBytes: 1000 }),
    ).toBe(100);
  });
});

describe('stepEngineInstall', () => {
  it('shows a running download with its part', () => {
    const step = stepEngineInstall(null, ev({ percent: 50, speedBps: 2_000_000, etaSeconds: 9 }), {});
    expect(step.install).toMatchObject({
      status: 'downloading',
      progress: 25,
      speedBps: 2_000_000,
      etaSeconds: 9,
      taskId: 'sdcli-binary',
      part: 1,
      parts: 2,
      build: 'cuda12',
    });
    expect(step.settled).toBeUndefined();
    expect(step.error).toBeUndefined();
  });

  it('keeps the bar when the first of two parts completes', () => {
    const step = stepEngineInstall(shown({ progress: 49, part: 1, parts: 2, build: 'cuda12' }), ev({ status: 'completed', percent: 100 }), {});
    expect(step.install).not.toBeNull();
    expect(step.install?.progress).toBe(50);
    expect(step.settled).toBeUndefined();
  });

  it('settles when the last part completes and nobody waits for the install call', () => {
    const step = stepEngineInstall(shown({ progress: 99, part: 2, parts: 2, build: 'cuda12' }), part2({ status: 'completed', percent: 100 }), {});
    expect(step).toEqual({ install: null, settled: true });
  });

  it('shows "finishing" after the last part while the install call is still open', () => {
    const step = stepEngineInstall(shown({ progress: 99, part: 2, parts: 2, build: 'cuda12' }), part2({ status: 'completed', percent: 100 }), {
      keepUntilResolved: true,
    });
    expect(step.install).toMatchObject({ finishing: true, progress: 100, build: 'cuda12' });
    expect(step.settled).toBeUndefined();
  });

  it('settles on a completed download that names no part', () => {
    const step = stepEngineInstall(shown({ progress: 90 }), ev({ status: 'completed', percent: 100, metadata: { type: 'sdcli-binary' } }), {});
    expect(step).toEqual({ install: null, settled: true });
  });

  it('reports a failed download and drops the bar', () => {
    expect(stepEngineInstall(shown(), ev({ status: 'failed', error: 'Checksum mismatch' }), {})).toEqual({
      install: null,
      error: 'Checksum mismatch',
    });
    expect(stepEngineInstall(shown(), ev({ status: 'failed' }), {}).error).toBe('Engine download failed');
  });

  it('drops the bar without an error when the download is cancelled', () => {
    expect(stepEngineInstall(shown(), ev({ status: 'cancelled' }), {})).toEqual({ install: null });
  });

  it('keeps the last progress when an event carries no percent', () => {
    const step = stepEngineInstall(shown({ progress: 31, part: 1, parts: 2, build: 'cuda12' }), ev({ percent: -1 }), {});
    expect(step.install?.progress).toBe(31);
  });

  it('maps an unknown status to queued', () => {
    expect(stepEngineInstall(null, ev({ status: 'verifying' }), {}).install?.status).toBe('queued');
  });

  it('marks the move to the Vulkan build after a CUDA install and restarts the bar', () => {
    const finishing = shown({ progress: 100, part: 2, parts: 2, build: 'cuda12', finishing: true });
    const step = stepEngineInstall(
      finishing,
      ev({ percent: 12, metadata: { type: 'sdcli-binary', build: 'vulkan', part: '1', parts: '1' } }),
      { keepUntilResolved: true },
    );
    expect(step.install).toMatchObject({ switched: true, build: 'vulkan', progress: 12, part: 1, parts: 1 });
    expect(step.install?.finishing).toBeUndefined();
  });

  it('never moves backwards across the two downloads of one build', () => {
    const buildBytes = 1000;
    const events = [
      ev({ status: 'queued' }),
      ev({ percent: 50, downloadedBytes: 100, totalBytes: 200 }),
      ev({ status: 'extracting', percent: 100, downloadedBytes: 200, totalBytes: 200 }),
      ev({ status: 'completed', percent: 100 }),
      part2({ status: 'queued' }),
      part2({ percent: 0, downloadedBytes: 0, totalBytes: 800 }),
      part2({ percent: 50, downloadedBytes: 400, totalBytes: 800 }),
      part2({ percent: 100, downloadedBytes: 800, totalBytes: 800 }),
    ];
    let install: EngineInstallStatus | null = null;
    const seen: number[] = [];
    for (const e of events) {
      install = stepEngineInstall(install, e, { buildBytes }).install;
      seen.push(install?.progress ?? -1);
    }
    expect(seen).toEqual([...seen].sort((a, b) => a - b));
    expect(seen[1]).toBe(10);
    expect(seen.at(-1)).toBe(100);
  });
});

describe('describeEngineInstall', () => {
  it('names the part of a build that has more than one download', () => {
    expect(describeEngineInstall(shown({ progress: 21.2, speedBps: 3_100_000, part: 1, parts: 2 }))).toBe(
      'Downloading part 1 of 2 · 21% · 3.1 MB/s',
    );
    expect(describeEngineInstall(shown({ status: 'extracting', part: 1, parts: 2 }))).toBe('Extracting part 1 of 2…');
    expect(describeEngineInstall(shown({ status: 'queued', part: 2, parts: 2 }))).toBe('Starting part 2 of 2…');
  });

  it('keeps the plain wording for a single download', () => {
    expect(describeEngineInstall(shown({ progress: 42, speedBps: 1_200_000, part: 1, parts: 1 }))).toBe('Downloading… 42% · 1.2 MB/s');
    expect(describeEngineInstall(shown({ status: 'extracting' }))).toBe('Extracting…');
    expect(describeEngineInstall(shown({ status: 'queued' }))).toBe('Starting…');
    expect(describeEngineInstall(shown({ status: 'paused', part: 1, parts: 2 }))).toBe('Paused');
  });

  it('says finishing once every download is done', () => {
    expect(describeEngineInstall(shown({ progress: 100, part: 2, parts: 2, finishing: true }))).toBe('Finishing…');
  });

  it('says so when the install moved to the Vulkan build', () => {
    expect(describeEngineInstall(shown({ progress: 12, part: 1, parts: 1, build: 'vulkan', switched: true }))).toBe(
      'Switching to the Vulkan build… 12%',
    );
  });
});
