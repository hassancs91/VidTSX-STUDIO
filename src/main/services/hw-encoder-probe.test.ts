import { beforeEach, describe, expect, it, vi } from 'vitest';

type ExecCallback = (err: Error | null, stdout: string, stderr: string) => void;
const execFile = vi.fn();
vi.mock('child_process', () => ({ execFile: (...args: unknown[]) => execFile(...args) }));
vi.mock('@remotion/renderer', () => ({
  RenderInternals: { getExecutablePath: () => 'C:/remotion/ffmpeg.exe' },
}));
vi.mock('../utils/paths', () => ({ getRemotionBinariesDir: () => null }));
vi.mock('../../logging/log-engine', () => ({
  logEngine: { createLogger: () => ({ info: vi.fn(), warn: vi.fn(), error: vi.fn(), debug: vi.fn() }) },
}));

import {
  hardwareEncoderFor,
  probeArgs,
  probeEncoder,
  probeFailureReason,
  resetEncoderProbe,
  resolveHardwareAcceleration,
  type EncoderProbe,
} from './hw-encoder-probe';

// What Remotion's ffmpeg printed on the Intel PC with no NVIDIA driver (2026-12-11).
const NO_NVCUDA = [
  '[h264_nvenc @ 0000022d8d0b8000] Cannot load nvcuda.dll',
  '[vost#0:0/h264_nvenc @ 0000022d8d3a38c0] Error while opening encoder - maybe incorrect parameters such as bit_rate, rate, width or height.',
  '[vost#0:0/h264_nvenc @ 0000022d8d3a38c0] Could not open encoder before EOF',
].join('\r\n');

const opens = async (): Promise<EncoderProbe> => ({ opens: true, reason: 'opened', ms: 1 });
const fails = async (): Promise<EncoderProbe> => ({ opens: false, reason: 'Cannot load nvcuda.dll', ms: 1 });

describe('hardwareEncoderFor', () => {
  it('names the NVENC encoder Remotion picks on Windows and Linux', () => {
    expect(hardwareEncoderFor('h264', 'win32')).toBe('h264_nvenc');
    expect(hardwareEncoderFor('h265', 'linux')).toBe('hevc_nvenc');
  });

  it('names none for a codec with no hardware encoder, or on macOS', () => {
    expect(hardwareEncoderFor('vp9', 'win32')).toBeNull();
    expect(hardwareEncoderFor('prores', 'win32')).toBeNull();
    expect(hardwareEncoderFor('h264', 'darwin')).toBeNull();
  });
});

describe('resolveHardwareAcceleration', () => {
  it('keeps if-possible when the hardware encoder opens (the RTX A3000)', async () => {
    const probe = vi.fn(opens);
    expect(await resolveHardwareAcceleration({ codec: 'h264', hardwareAcceleration: 'if-possible', crf: undefined }, probe, 'win32')).toBe('if-possible');
    expect(probe).toHaveBeenCalledWith('h264_nvenc');
  });

  it('falls back to the CPU when the hardware encoder does not open (no nvcuda.dll)', async () => {
    expect(await resolveHardwareAcceleration({ codec: 'h264', hardwareAcceleration: 'if-possible', crf: null }, fails, 'win32')).toBe('disable');
    expect(await resolveHardwareAcceleration({ codec: 'h265', hardwareAcceleration: 'if-possible', crf: undefined }, fails, 'win32')).toBe('disable');
  });

  it('probes nothing for disable, required, a CRF or a software-only codec', async () => {
    const probe = vi.fn(fails);
    expect(await resolveHardwareAcceleration({ codec: 'h264', hardwareAcceleration: undefined, crf: undefined }, probe, 'win32')).toBe('disable');
    expect(await resolveHardwareAcceleration({ codec: 'h264', hardwareAcceleration: 'disable', crf: undefined }, probe, 'win32')).toBe('disable');
    // 'required' keeps Remotion's behaviour: fail rather than fall back.
    expect(await resolveHardwareAcceleration({ codec: 'h264', hardwareAcceleration: 'required', crf: undefined }, probe, 'win32')).toBe('required');
    expect(await resolveHardwareAcceleration({ codec: 'h264', hardwareAcceleration: 'if-possible', crf: 23 }, probe, 'win32')).toBe('if-possible');
    expect(await resolveHardwareAcceleration({ codec: 'vp9', hardwareAcceleration: 'if-possible', crf: undefined }, probe, 'win32')).toBe('if-possible');
    expect(probe).not.toHaveBeenCalled();
  });
});

describe('probeEncoder', () => {
  beforeEach(() => {
    resetEncoderProbe();
    execFile.mockReset();
  });

  it('encodes one frame with the encoder, from the ffmpeg folder, once per app run', async () => {
    execFile.mockImplementation((_file: string, _args: string[], _opts: unknown, cb: ExecCallback) => cb(null, '', ''));
    const [a, b] = await Promise.all([probeEncoder('h264_nvenc'), probeEncoder('h264_nvenc')]);
    expect(a).toBe(b);
    expect(a.opens).toBe(true);
    expect(execFile).toHaveBeenCalledTimes(1);
    const [file, args, opts] = execFile.mock.calls[0] as [string, string[], { cwd: string; timeout: number }];
    expect(file).toBe('C:/remotion/ffmpeg.exe');
    expect(args).toEqual(probeArgs('h264_nvenc'));
    expect(args).toContain('h264_nvenc');
    expect(opts.cwd.replace(/\\/g, '/')).toBe('C:/remotion');
    expect(opts.timeout).toBeGreaterThan(0);
  });

  it('answers does-not-open with ffmpeg\'s reason when the encode fails', async () => {
    execFile.mockImplementation((_file: string, _args: string[], _opts: unknown, cb: ExecCallback) =>
      cb(new Error('Command failed'), '', NO_NVCUDA));
    const answer = await probeEncoder('h264_nvenc');
    expect(answer).toMatchObject({ opens: false, reason: 'Cannot load nvcuda.dll' });
  });

  it('never rejects, even when ffmpeg cannot be started', async () => {
    execFile.mockImplementation(() => {
      throw new Error('spawn ENOENT');
    });
    const answer = await probeEncoder('hevc_nvenc');
    expect(answer.opens).toBe(false);
    expect(answer.reason).toContain('spawn ENOENT');
  });
});

describe('probeFailureReason', () => {
  it('takes the encoder\'s own line, else the first line, else the fallback', () => {
    expect(probeFailureReason(NO_NVCUDA, 'h264_nvenc', 'x')).toBe('Cannot load nvcuda.dll');
    expect(probeFailureReason('Unknown encoder \'h264_nvenc\'', 'h264_nvenc', 'x')).toBe('Unknown encoder \'h264_nvenc\'');
    expect(probeFailureReason('', 'h264_nvenc', 'Command failed')).toBe('Command failed');
  });
});
