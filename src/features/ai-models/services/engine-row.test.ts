import { describe, expect, it } from 'vitest';
import { engineBuildLabel, engineRowState, formatDownloadSize, type EngineRowStatus } from './engine-row';

const CUDA_BYTES = 975_817_543;
const VULKAN_BYTES = 30_312_081;
const BUILDS = [
  { id: 'cuda12' as const, label: 'CUDA 12', downloadBytes: CUDA_BYTES },
  { id: 'vulkan' as const, label: 'Vulkan', downloadBytes: VULKAN_BYTES },
];
const VULKAN_HINT = 'Smaller download (30 MB). Slower on NVIDIA cards; use it if the CUDA build does not work.';

function status(over: Partial<EngineRowStatus> = {}): EngineRowStatus {
  return { installed: false, build: 'cuda12', downloadBytes: CUDA_BYTES, builds: BUILDS, ...over };
}

function row(over: Partial<EngineRowStatus> = {}) {
  return engineRowState({ loading: false, installing: false, status: status(over) });
}

describe('formatDownloadSize', () => {
  it('writes decimal megabytes, as the engine side does', () => {
    expect(formatDownloadSize(CUDA_BYTES)).toBe('~976 MB');
    expect(formatDownloadSize(VULKAN_BYTES)).toBe('~30 MB');
  });

  it('answers null when the size is not known', () => {
    expect(formatDownloadSize(undefined)).toBeNull();
    expect(formatDownloadSize(0)).toBeNull();
    expect(formatDownloadSize(Number.NaN)).toBeNull();
  });
});

describe('engineBuildLabel', () => {
  it('takes the label main sends, and knows both builds without it', () => {
    expect(engineBuildLabel('vulkan', BUILDS)).toBe('Vulkan');
    expect(engineBuildLabel('cuda12')).toBe('CUDA 12');
    expect(engineBuildLabel('vulkan')).toBe('Vulkan');
    expect(engineBuildLabel('other')).toBe('other');
  });
});

describe('engineRowState', () => {
  it('is checking until the first status read answers', () => {
    const r = engineRowState({ loading: true, installing: false, status: null });
    expect(r.state).toBe('checking');
    expect(r.actionLabel).toBeUndefined();
    expect(r.choice).toBeUndefined();
  });

  it('is installing while a download runs, with no action and no choice', () => {
    const r = engineRowState({ loading: false, installing: true, status: status({ outdated: true }) });
    expect(r.state).toBe('installing');
    expect(r.actionLabel).toBeUndefined();
    expect(r.choice).toBeUndefined();
  });

  it('not installed on an NVIDIA machine: Install, the CUDA size, the Vulkan choice', () => {
    const r = row();
    expect(r.state).toBe('missing');
    expect(r.actionLabel).toBe('Install');
    expect(r.detail).toBe('Needed to generate · ~976 MB');
    expect(r.description).toContain('(~976 MB)');
    expect(r.description).not.toContain('36 MB');
    expect(r.choice).toEqual({ build: 'vulkan', label: 'Use the Vulkan build', hint: VULKAN_HINT });
  });

  it('not installed on any other machine: the Vulkan size, no choice', () => {
    const r = row({ build: 'vulkan', downloadBytes: VULKAN_BYTES });
    expect(r.state).toBe('missing');
    expect(r.detail).toBe('Needed to generate · ~30 MB');
    expect(r.description).toContain('(~30 MB)');
    expect(r.choice).toBeUndefined();
  });

  it('an older engine reads as an update, not as "not installed"', () => {
    const r = row({ outdated: true });
    expect(r.state).toBe('update-available');
    expect(r.actionLabel).toBe('Update');
    expect(r.detail).toBe('Update needed to generate · ~976 MB');
    expect(r.choice?.build).toBe('vulkan');
    expect(r.choice?.confirmLabel).toBeUndefined();
  });

  it('installed with the automatic build: no action, no detail, the choice asks twice', () => {
    const r = row({ installed: true, installedBuild: 'cuda12' });
    expect(r.state).toBe('installed');
    expect(r.actionLabel).toBeUndefined();
    expect(r.detail).toBeUndefined();
    expect(r.choice?.build).toBe('vulkan');
    expect(r.choice?.confirmLabel).toBe('Confirm: replace the CUDA 12 build');
  });

  it('installed with another build than the automatic one: says which, offers nothing', () => {
    const r = row({ installed: true, installedBuild: 'vulkan' });
    expect(r.state).toBe('installed');
    expect(r.detail).toBe('Vulkan build');
    expect(r.description).toContain('(~30 MB)');
    expect(r.choice).toBeUndefined();
  });

  it('installed with no build on record (the dev drop-in): no detail, no choice', () => {
    const r = row({ installed: true });
    expect(r.state).toBe('installed');
    expect(r.detail).toBeUndefined();
    expect(r.choice).toBeUndefined();
  });

  it('installed wins over outdated', () => {
    expect(row({ installed: true, outdated: true, installedBuild: 'cuda12' }).state).toBe('installed');
  });

  it('a failed status read still offers Install, with no size and no choice', () => {
    const r = engineRowState({ loading: false, installing: false, status: null });
    expect(r.state).toBe('missing');
    expect(r.actionLabel).toBe('Install');
    expect(r.detail).toBe('Needed to generate');
    expect(r.description).not.toContain('MB');
    expect(r.choice).toBeUndefined();
  });

  it('leaves the size out when the status carries none', () => {
    const r = engineRowState({ loading: false, installing: false, status: { installed: false, build: 'cuda12' } });
    expect(r.detail).toBe('Needed to generate');
    expect(r.choice?.hint).toBe('Smaller download. Slower on NVIDIA cards; use it if the CUDA build does not work.');
  });
});
