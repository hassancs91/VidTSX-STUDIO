import { beforeEach, describe, expect, it, vi } from 'vitest';
import { SDCLI_RELEASE_TAG } from './sdcli-builds';

const h = vi.hoisted(() => ({
  state: { value: 'missing' as 'missing' | 'outdated' | 'current' },
  markerBuild: { value: null as 'cuda12' | 'vulkan' | null },
  installing: { value: false },
  gpuName: { value: null as string | null },
  gpuFails: { value: false },
}));

vi.mock('./sdimage-models', () => ({
  isSdCliInstalled: () => h.state.value === 'current',
  getSdCliBinaryPath: () => 'C:/ud/sd-cli/sd-cli.exe',
  getSdCliEngineState: () => h.state.value,
  readSdCliMarker: () => (h.markerBuild.value ? { releaseTag: 'any', build: h.markerBuild.value } : null),
}));
vi.mock('./sdcli-install', () => ({ isSdCliInstalling: () => h.installing.value }));
vi.mock('./ai-runtime/gpu', () => ({
  getGpuFacts: async () => {
    if (h.gpuFails.value) throw new Error('nvidia-smi broke');
    return h.gpuName.value ? { name: h.gpuName.value, driverVersion: null, vramTotalMB: null } : null;
  },
}));

import { getSdCliStatus } from './sdcli-status';

const VULKAN_BYTES = 30_312_081;
const CUDA_BYTES = 412_365_497 + 563_452_046;

beforeEach(() => {
  h.state.value = 'missing';
  h.markerBuild.value = null;
  h.installing.value = false;
  h.gpuName.value = null;
  h.gpuFails.value = false;
});

describe('getSdCliStatus', () => {
  it('no engine, no NVIDIA card: an install would fetch the Vulkan build', async () => {
    const status = await getSdCliStatus();
    expect(status).toMatchObject({
      installed: false,
      installing: false,
      outdated: false,
      path: 'C:/ud/sd-cli/sd-cli.exe',
      build: 'vulkan',
      downloadBytes: VULKAN_BYTES,
      releaseTag: SDCLI_RELEASE_TAG,
    });
    expect(status.installedBuild).toBeUndefined();
  });

  it('lists every build with its download size, for a choice by hand', async () => {
    const status = await getSdCliStatus();
    expect(status.builds).toEqual([
      { id: 'cuda12', label: 'CUDA 12', downloadBytes: CUDA_BYTES },
      { id: 'vulkan', label: 'Vulkan', downloadBytes: VULKAN_BYTES },
    ]);
  });

  it('an older engine on an NVIDIA machine: outdated, not installed, the CUDA build is next', async () => {
    h.state.value = 'outdated';
    h.gpuName.value = 'NVIDIA GeForce RTX 3060';
    const status = await getSdCliStatus();
    expect(status).toMatchObject({ installed: false, outdated: true, build: 'cuda12', downloadBytes: CUDA_BYTES });
    expect(status.installedBuild).toBeUndefined();
  });

  it('a current engine reports the build on disk, which can differ from the build the card would get', async () => {
    h.state.value = 'current';
    h.markerBuild.value = 'vulkan';
    h.gpuName.value = 'NVIDIA GeForce GTX 960';
    const status = await getSdCliStatus();
    expect(status).toMatchObject({ installed: true, outdated: false, build: 'cuda12', installedBuild: 'vulkan' });
  });

  it('passes on a running install', async () => {
    h.installing.value = true;
    expect((await getSdCliStatus()).installing).toBe(true);
  });

  it('never throws: a failing GPU query reads as no NVIDIA card', async () => {
    h.gpuFails.value = true;
    const status = await getSdCliStatus();
    expect(status.build).toBe('vulkan');
  });
});
