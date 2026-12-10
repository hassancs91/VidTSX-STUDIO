import { beforeEach, describe, expect, it, vi } from 'vitest';

const h = vi.hoisted(() => ({ execFile: vi.fn() }));

vi.mock('child_process', () => ({ execFile: h.execFile, default: { execFile: h.execFile } }));

import { hasCudaDevice, listSdCliDevices, parseSdCliDevices } from './sdcli-devices';

type ExecCallback = (err: Error | null, stdout: string, stderr: string) => void;

/** The real stdout of the pinned Vulkan build (master-1106-532d2c1) on a laptop with two GPUs. */
const VULKAN_STDOUT =
  'Vulkan0\tNVIDIA RTX A3000 Laptop GPU\r\n' +
  'Vulkan1\tIntel(R) UHD Graphics\r\n' +
  'CPU\t11th Gen Intel(R) Core(TM) i7-11800H @ 2.30GHz\r\n';

/**
 * The CUDA build was not run in this session, so its line is an assumption built on the Vulkan
 * naming above (backend name + index). `hasCudaDevice` does not depend on that name: the CUDA
 * build has no other GPU backend, so any device that is not the CPU is its GPU device.
 */
const CUDA_STDOUT = 'CUDA0\tNVIDIA GeForce RTX 3060\r\nCPU\tAMD Ryzen 5 5600X 6-Core Processor\r\n';

function answer(err: Error | null, stdout: string): void {
  h.execFile.mockImplementation((_file: string, _args: string[], _opts: unknown, cb: ExecCallback) => {
    cb(err, stdout, '');
  });
}

beforeEach(() => {
  h.execFile.mockReset();
});

describe('parseSdCliDevices', () => {
  it('reads one device per line of the real Vulkan listing', () => {
    expect(parseSdCliDevices(VULKAN_STDOUT)).toEqual([
      { name: 'Vulkan0', description: 'NVIDIA RTX A3000 Laptop GPU' },
      { name: 'Vulkan1', description: 'Intel(R) UHD Graphics' },
      { name: 'CPU', description: '11th Gen Intel(R) Core(TM) i7-11800H @ 2.30GHz' },
    ]);
  });

  it('skips blank lines, lines with no tab and log lines', () => {
    const text = '\nggml_vulkan: Found 2 Vulkan devices:\nload_backend: loaded CPU backend\tfrom x.dll\nCPU\tSome CPU\n';
    expect(parseSdCliDevices(text)).toEqual([{ name: 'CPU', description: 'Some CPU' }]);
  });

  it('gives an empty list for empty output', () => {
    expect(parseSdCliDevices('')).toEqual([]);
  });
});

describe('hasCudaDevice', () => {
  it('is true for the assumed CUDA0 line', () => {
    expect(hasCudaDevice(parseSdCliDevices(CUDA_STDOUT))).toBe(true);
  });

  it('is true for a GPU device with any other name: the CUDA build has no other GPU backend', () => {
    expect(hasCudaDevice(parseSdCliDevices('cuda:0\tNVIDIA GeForce RTX 3060\r\nCPU\tSome CPU\r\n'))).toBe(true);
    expect(hasCudaDevice([{ name: 'GPU0', description: 'NVIDIA GeForce RTX 4070' }])).toBe(true);
    expect(hasCudaDevice([{ name: 'cuda1', description: 'x' }])).toBe(true);
  });

  it('is false when the CPU is the only device, in any letter case', () => {
    expect(hasCudaDevice([{ name: 'CPU', description: 'Some CPU' }])).toBe(false);
    expect(hasCudaDevice([{ name: 'cpu', description: 'Some CPU' }])).toBe(false);
    expect(hasCudaDevice([{ name: 'Cpu', description: 'Some CPU' }])).toBe(false);
  });

  it('is false for an empty list', () => {
    expect(hasCudaDevice([])).toBe(false);
  });
});

describe('listSdCliDevices', () => {
  it('runs the exe with --list-devices from its own folder and returns the devices', async () => {
    answer(null, CUDA_STDOUT);
    const listing = await listSdCliDevices('C:/ud/sd-cli/sd-cli.exe');
    expect(listing.error).toBeNull();
    expect(listing.devices.map((d) => d.name)).toEqual(['CUDA0', 'CPU']);
    const [file, args, opts] = h.execFile.mock.calls[0] as [string, string[], { cwd: string; windowsHide: boolean }];
    expect(file).toBe('C:/ud/sd-cli/sd-cli.exe');
    expect(args).toEqual(['--list-devices']);
    expect(opts.cwd.replace(/\\/g, '/')).toBe('C:/ud/sd-cli');
    expect(opts.windowsHide).toBe(true);
  });

  it('never rejects: an exe that does not start gives no devices and the reason', async () => {
    answer(new Error('spawn UNKNOWN'), '');
    const listing = await listSdCliDevices('C:/ud/sd-cli/sd-cli.exe');
    expect(listing.devices).toEqual([]);
    expect(listing.error).toBe('spawn UNKNOWN');
  });
});
