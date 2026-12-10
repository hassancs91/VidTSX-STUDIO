// The engine install × a running local generation (release 2.0, X23). A running sd-cli holds
// the exe and its DLLs open: an install started then removed the unlocked engine files, stopped
// at the locked ones and left half an engine. The install now refuses at its very start, before
// the folder is touched, and works again once the generation has ended.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const h = vi.hoisted(() => ({
  files: new Set<string>(),
  events: [] as string[],
  imageRunning: { value: false },
  videoRunning: { value: false },
  enqueueDownload: vi.fn(),
  base: (p: string): string => p.split(/[\\/]/).pop() ?? p,
}));

// The engine folder as an in-memory list of file names; every touch of it is an event.
vi.mock('fs/promises', () => {
  const api = {
    mkdir: async (): Promise<void> => {
      h.events.push('mkdir');
    },
    readdir: async (): Promise<string[]> => [...h.files],
    unlink: async (p: string): Promise<void> => {
      const name = h.base(p);
      if (!h.files.has(name)) throw Object.assign(new Error(`ENOENT: ${name}`), { code: 'ENOENT' });
      h.files.delete(name);
      h.events.push(`unlink ${name}`);
    },
    writeFile: async (p: string): Promise<void> => {
      h.files.add(h.base(p));
      h.events.push(`write ${h.base(p)}`);
    },
  };
  return { default: api, ...api };
});
vi.mock('./download-manager', () => ({ enqueueDownload: h.enqueueDownload }));
vi.mock('./ai-runtime/gpu', () => ({ getGpuFacts: async () => null }));
vi.mock('./sdimage-models', () => ({
  getSdCliUserDir: () => 'C:/ud/sd-cli',
  isSdCliInstalled: () => h.files.has('sd-cli.exe') && h.files.has('vidtsx-engine.json'),
  readSdCliMarker: () => null,
}));
vi.mock('./sdcli-devices', () => ({
  hasCudaDevice: () => true,
  listSdCliDevices: async () => ({ devices: [], error: null }),
}));
vi.mock('../../logging/log-engine', () => ({
  logEngine: {
    createLogger: () => ({ info: () => undefined, warn: () => undefined, error: () => undefined, debug: () => undefined }),
  },
}));
vi.mock('../../local-image-engine/sd-cli-runner', () => ({ isRunning: () => h.imageRunning.value }));
vi.mock('../../local-video-engine/video-cli-runner', () => ({ isVideoRunning: () => h.videoRunning.value }));

import { SDCLI_MARKER_FILE } from './sdcli-builds';
import { installSdCli, isSdCliInstalling } from './sdcli-install';

const BUSY =
  'A local image or video generation is running. Wait for it to finish, or stop it, then install the engine.';
const OLD_ENGINE = ['sd-cli.exe', 'stable-diffusion.dll', SDCLI_MARKER_FILE];

const realPlatform = process.platform;
const setPlatform = (value: NodeJS.Platform): void => {
  Object.defineProperty(process, 'platform', { value, configurable: true });
};
const filesNow = (): string[] => [...h.files].sort();

beforeEach(() => {
  setPlatform('win32');
  h.files.clear();
  for (const name of OLD_ENGINE) h.files.add(name);
  h.events.length = 0;
  h.imageRunning.value = false;
  h.videoRunning.value = false;
  h.enqueueDownload.mockReset();
  // The one zip of the Vulkan build "extracts" a new exe.
  h.enqueueDownload.mockImplementation(async () => {
    h.files.add('sd-cli.exe');
  });
});

afterEach(() => {
  setPlatform(realPlatform);
});

describe('installSdCli — a local generation is running (X23)', () => {
  it.each([
    ['an image generation', 'imageRunning'],
    ['a video generation', 'videoRunning'],
  ] as const)('refuses while %s runs, before the engine folder is touched', async (_label, side) => {
    h[side].value = true;
    await expect(installSdCli()).rejects.toThrow(BUSY);
    expect(h.events).toEqual([]);
    expect(filesNow()).toEqual([...OLD_ENGINE].sort());
    expect(h.enqueueDownload).not.toHaveBeenCalled();
    expect(isSdCliInstalling()).toBe(false);
  });

  it('refuses a build chosen by hand too', async () => {
    h.videoRunning.value = true;
    await expect(installSdCli('vulkan')).rejects.toThrow(BUSY);
    expect(h.events).toEqual([]);
    expect(h.enqueueDownload).not.toHaveBeenCalled();
  });

  it('installs once the generation has ended', async () => {
    h.imageRunning.value = true;
    await expect(installSdCli()).rejects.toThrow(BUSY);
    h.imageRunning.value = false;
    await installSdCli();
    expect(h.enqueueDownload).toHaveBeenCalledTimes(1);
    expect(h.events).toContain('unlink stable-diffusion.dll');
    expect(h.events.at(-1)).toBe(`write ${SDCLI_MARKER_FILE}`);
  });

  it('does not refuse a call that joins an install already under way', async () => {
    let finishDownload: () => void = () => undefined;
    h.enqueueDownload.mockImplementation(
      () =>
        new Promise<void>((resolve) => {
          finishDownload = () => {
            h.files.add('sd-cli.exe');
            resolve();
          };
        }),
    );
    const first = installSdCli();
    await vi.waitFor(() => expect(h.enqueueDownload).toHaveBeenCalledTimes(1));
    h.videoRunning.value = true;
    const second = installSdCli();
    expect(second).toBe(first);
    finishDownload();
    await expect(second).resolves.toBeUndefined();
  });
});
