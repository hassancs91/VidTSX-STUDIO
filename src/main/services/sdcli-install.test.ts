import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { SDCLI_BUILDS, SDCLI_MARKER_FILE, SDCLI_RELEASE_TAG } from './sdcli-builds';

const h = vi.hoisted(() => ({
  files: new Set<string>(),
  text: new Map<string, string>(),
  locked: new Set<string>(),
  events: [] as string[],
  gpuName: { value: null as string | null },
  devices: { stdout: '', error: null as Error | null },
  enqueueDownload: vi.fn(),
  execFile: vi.fn(),
  warn: vi.fn(),
  base: (p: string): string => p.split(/[\\/]/).pop() ?? p,
}));

// The engine folder as an in-memory list of file names.
vi.mock('fs/promises', () => {
  const api = {
    mkdir: async (): Promise<void> => undefined,
    readdir: async (): Promise<string[]> => [...h.files],
    unlink: async (p: string): Promise<void> => {
      const name = h.base(p);
      if (!h.files.has(name)) throw Object.assign(new Error(`ENOENT: ${name}`), { code: 'ENOENT' });
      if (h.locked.has(name)) throw Object.assign(new Error(`EBUSY: ${name}`), { code: 'EBUSY' });
      h.files.delete(name);
      h.events.push(`unlink ${name}`);
    },
    writeFile: async (p: string, text: string): Promise<void> => {
      const name = h.base(p);
      h.files.add(name);
      h.text.set(name, text);
      h.events.push(`write ${name}`);
    },
  };
  return { default: api, ...api };
});
vi.mock('child_process', () => ({ execFile: h.execFile, default: { execFile: h.execFile } }));
vi.mock('./download-manager', () => ({ enqueueDownload: h.enqueueDownload }));
vi.mock('./ai-runtime/gpu', () => ({
  getGpuFacts: async () =>
    h.gpuName.value ? { name: h.gpuName.value, driverVersion: '551.23', vramTotalMB: 12288 } : null,
}));
vi.mock('./sdimage-models', () => ({
  getSdCliUserDir: () => 'C:/ud/sd-cli',
  isSdCliInstalled: () => h.files.has('sd-cli.exe') && h.files.has('vidtsx-engine.json'),
  readSdCliMarker: () => {
    const text = h.files.has('vidtsx-engine.json') ? h.text.get('vidtsx-engine.json') : undefined;
    return text ? JSON.parse(text) : null;
  },
}));
vi.mock('../../logging/log-engine', () => ({
  logEngine: {
    createLogger: () => ({ info: () => undefined, warn: h.warn, error: () => undefined, debug: () => undefined }),
  },
}));

import { SDCLI_DOWNLOAD_TYPE, installSdCli, isSdCliInstalling, sdCliInstallNeeded } from './sdcli-install';

interface DownloadCall {
  id: string;
  url: string;
  destPath: string;
  sha256: string;
  extraction: { format: string; destDir: string; deleteArchive: boolean };
  metadata: Record<string, string>;
}
type ExecCallback = (err: Error | null, stdout: string, stderr: string) => void;

const [CUDA_ZIP, CUDART_ZIP] = SDCLI_BUILDS.cuda12.assets;
const [VULKAN_ZIP] = SDCLI_BUILDS.vulkan.assets;
const SERVER_FILES = ['sd-server.exe', 'start-server.bat', 'start-server.sh'];
const CUDART_DLLS = ['cublas64_12.dll', 'cublasLt64_12.dll', 'cudart64_12.dll'];

/** What each zip "extracts". The exe, server and backend DLL names are the real ones; the rest are stand-ins. */
const ZIP_CONTENT: Record<string, string[]> = {
  [CUDA_ZIP.fileName]: ['sd-cli.exe', ...SERVER_FILES, 'stable-diffusion.dll', 'ggml-cuda.dll', 'licence-stand-in.txt'],
  [CUDART_ZIP.fileName]: CUDART_DLLS,
  [VULKAN_ZIP.fileName]: ['sd-cli.exe', ...SERVER_FILES, 'stable-diffusion.dll', 'ggml-vulkan.dll', 'licence-stand-in.txt'],
};
const CUDA_DEVICES = 'CUDA0\tNVIDIA GeForce RTX 3060\r\nCPU\tSome CPU\r\n';
const NO_CUDA_DEVICES = 'CPU\tSome CPU\r\n';

const realPlatform = process.platform;
function setPlatform(value: string): void {
  Object.defineProperty(process, 'platform', { value, configurable: true });
}
function extract(opts: DownloadCall): void {
  const zip = h.base(opts.destPath);
  h.events.push(`download ${zip}`);
  for (const name of ZIP_CONTENT[zip] ?? []) h.files.add(name);
}
const downloads = (): DownloadCall[] => h.enqueueDownload.mock.calls.map(([opts]) => opts as DownloadCall);
const marker = (): unknown => JSON.parse(h.text.get(SDCLI_MARKER_FILE) ?? 'null');

beforeEach(() => {
  setPlatform('win32');
  h.files.clear();
  h.text.clear();
  h.locked.clear();
  h.events.length = 0;
  h.gpuName.value = null;
  h.devices.stdout = CUDA_DEVICES;
  h.devices.error = null;
  h.warn.mockReset();
  h.enqueueDownload.mockReset();
  h.enqueueDownload.mockImplementation(async (opts: DownloadCall) => extract(opts));
  h.execFile.mockReset();
  h.execFile.mockImplementation((_file: string, _args: string[], _opts: unknown, cb: ExecCallback) => {
    h.events.push('list-devices');
    cb(h.devices.error, h.devices.stdout, '');
  });
});

afterEach(() => {
  setPlatform(realPlatform);
});

describe('installSdCli — build choice and downloads', () => {
  it('installs the Vulkan build in one download when there is no NVIDIA card', async () => {
    await installSdCli();
    expect(downloads()).toHaveLength(1);
    const [call] = downloads();
    expect(call.id).toBe('sdcli-binary');
    expect(call.url).toBe(VULKAN_ZIP.url);
    expect(call.sha256).toBe(VULKAN_ZIP.sha256);
    expect(h.base(call.destPath)).toBe(VULKAN_ZIP.fileName);
    expect(call.extraction).toEqual({ format: 'zip', destDir: 'C:/ud/sd-cli', deleteArchive: true });
    expect(call.metadata).toEqual({ type: SDCLI_DOWNLOAD_TYPE, build: 'vulkan', part: '1', parts: '1' });
    expect(marker()).toEqual({ releaseTag: SDCLI_RELEASE_TAG, build: 'vulkan' });
    expect(h.execFile).not.toHaveBeenCalled();
  });

  it('installs the CUDA build in two downloads, in order, on an NVIDIA card', async () => {
    h.gpuName.value = 'NVIDIA GeForce RTX 3060';
    await installSdCli();
    expect(downloads().map((d) => [d.id, d.url, d.sha256])).toEqual([
      ['sdcli-binary', CUDA_ZIP.url, CUDA_ZIP.sha256],
      ['sdcli-runtime', CUDART_ZIP.url, CUDART_ZIP.sha256],
    ]);
    expect(downloads().map((d) => d.metadata)).toEqual([
      { type: 'sdcli-binary', build: 'cuda12', part: '1', parts: '2' },
      { type: 'sdcli-binary', build: 'cuda12', part: '2', parts: '2' },
    ]);
    for (const name of ['sd-cli.exe', 'ggml-cuda.dll', ...CUDART_DLLS]) expect(h.files.has(name)).toBe(true);
    expect(marker()).toEqual({ releaseTag: SDCLI_RELEASE_TAG, build: 'cuda12' });
    const [file, args] = h.execFile.mock.calls[0] as [string, string[]];
    expect(h.base(file)).toBe('sd-cli.exe');
    expect(args).toEqual(['--list-devices']);
  });

  it('removes the server files and writes the marker last', async () => {
    await installSdCli();
    for (const name of SERVER_FILES) expect(h.files.has(name)).toBe(false);
    expect(h.files.has('licence-stand-in.txt')).toBe(true);
    expect(h.events.at(-1)).toBe(`write ${SDCLI_MARKER_FILE}`);
  });

  it('a build chosen by hand wins over the card', async () => {
    h.gpuName.value = 'NVIDIA GeForce RTX 3060';
    await installSdCli('vulkan');
    expect(downloads().map((d) => d.url)).toEqual([VULKAN_ZIP.url]);
    expect(marker()).toEqual({ releaseTag: SDCLI_RELEASE_TAG, build: 'vulkan' });
  });
});

describe('installSdCli — replacing what is on disk', () => {
  it('clears an older engine before the first download and keeps files that are not engine files', async () => {
    // A 1.1.1 install (master-778): no marker, a DLL the new zip does not bring, a left-over zip.
    for (const name of ['sd-cli.exe', 'ggml-vulkan.dll', 'ggml-only-in-778.dll', 'old-notes.txt', 'sd-master-c00a9e9-bin-win-vulkan-x64.zip', 'keep.json']) {
      h.files.add(name);
    }
    await installSdCli();
    expect(h.files.has('ggml-only-in-778.dll')).toBe(false);
    expect(h.files.has('old-notes.txt')).toBe(false);
    expect(h.files.has('sd-master-c00a9e9-bin-win-vulkan-x64.zip')).toBe(false);
    expect(h.files.has('keep.json')).toBe(true);
    const firstDownload = h.events.findIndex((e) => e.startsWith('download '));
    expect(h.events.slice(0, firstDownload)).toContain('unlink ggml-only-in-778.dll');
    expect(h.events.slice(0, firstDownload)).toContain('unlink sd-cli.exe');
  });

  it('removes the old marker before any other file', async () => {
    h.files.add('sd-cli.exe');
    h.files.add(SDCLI_MARKER_FILE);
    h.text.set(SDCLI_MARKER_FILE, JSON.stringify({ releaseTag: 'master-0000-old', build: 'vulkan' }));
    await installSdCli();
    expect(h.events[0]).toBe(`unlink ${SDCLI_MARKER_FILE}`);
  });

  it('keeps the zip of the build being installed (a download that can resume)', async () => {
    h.files.add(VULKAN_ZIP.fileName);
    h.files.add(CUDA_ZIP.fileName);
    await installSdCli();
    expect(h.events).not.toContain(`unlink ${VULKAN_ZIP.fileName}`);
    expect(h.events).toContain(`unlink ${CUDA_ZIP.fileName}`);
  });

  it('stops with a readable error when an old engine file is in use, before any download', async () => {
    h.files.add('sd-cli.exe');
    h.locked.add('sd-cli.exe');
    await expect(installSdCli()).rejects.toThrow(/sd-cli\.exe.*try again/i);
    expect(h.enqueueDownload).not.toHaveBeenCalled();
    expect(isSdCliInstalling()).toBe(false);
  });

  it('leaves no marker when a download fails', async () => {
    h.enqueueDownload.mockRejectedValueOnce(new Error('SHA-256 mismatch'));
    await expect(installSdCli()).rejects.toThrow('SHA-256 mismatch');
    expect(h.files.has(SDCLI_MARKER_FILE)).toBe(false);
    expect(isSdCliInstalling()).toBe(false);
  });
});

describe('installSdCli — the check after a CUDA install', () => {
  beforeEach(() => {
    h.gpuName.value = 'NVIDIA GeForce GTX 960';
  });

  it('installs the Vulkan build instead when the CUDA build lists no CUDA device', async () => {
    h.devices.stdout = NO_CUDA_DEVICES;
    await installSdCli();
    expect(downloads().map((d) => d.url)).toEqual([CUDA_ZIP.url, CUDART_ZIP.url, VULKAN_ZIP.url]);
    expect(marker()).toEqual({ releaseTag: SDCLI_RELEASE_TAG, build: 'vulkan' });
    for (const name of ['ggml-cuda.dll', ...CUDART_DLLS]) expect(h.files.has(name)).toBe(false);
    expect(h.files.has('ggml-vulkan.dll')).toBe(true);
    expect(h.warn).toHaveBeenCalledTimes(1);
  });

  it('does the same when the CUDA build does not start at all', async () => {
    h.devices.stdout = '';
    h.devices.error = new Error('exit code 3221225781');
    await installSdCli();
    expect(marker()).toEqual({ releaseTag: SDCLI_RELEASE_TAG, build: 'vulkan' });
  });

  it('keeps a CUDA build that was chosen by hand, and logs the problem', async () => {
    h.devices.stdout = NO_CUDA_DEVICES;
    await installSdCli('cuda12');
    expect(downloads()).toHaveLength(2);
    expect(marker()).toEqual({ releaseTag: SDCLI_RELEASE_TAG, build: 'cuda12' });
    expect(h.warn).toHaveBeenCalledTimes(1);
  });
});

describe('installSdCli — one install at a time', () => {
  it('shares one install between concurrent calls', async () => {
    let release: () => void = () => undefined;
    h.enqueueDownload.mockImplementationOnce(async (opts: DownloadCall) => {
      await new Promise<void>((resolve) => {
        release = resolve;
      });
      extract(opts);
    });
    const first = installSdCli();
    const second = installSdCli();
    expect(second).toBe(first);
    expect(isSdCliInstalling()).toBe(true);
    expect(sdCliInstallNeeded()).toBe(true);
    await vi.waitFor(() => expect(h.enqueueDownload).toHaveBeenCalledTimes(1));
    release();
    await first;
    expect(isSdCliInstalling()).toBe(false);
    expect(h.enqueueDownload).toHaveBeenCalledTimes(1);
  });

  it('refuses platforms other than Windows', async () => {
    setPlatform('linux');
    await expect(installSdCli()).rejects.toThrow(/Windows only/);
    expect(h.enqueueDownload).not.toHaveBeenCalled();
  });
});

describe('sdCliInstallNeeded', () => {
  it('is true when no current engine is on disk', () => {
    expect(sdCliInstallNeeded()).toBe(true);
  });

  it('is false for a current engine, and for a hand choice of the build already on disk', async () => {
    await installSdCli();
    expect(sdCliInstallNeeded()).toBe(false);
    expect(sdCliInstallNeeded(null)).toBe(false);
    expect(sdCliInstallNeeded('vulkan')).toBe(false);
  });

  it('is true when a hand choice asks for the other build', async () => {
    await installSdCli();
    expect(sdCliInstallNeeded('cuda12')).toBe(true);
  });
});
