import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import fs from 'fs/promises';
import os from 'os';
import path from 'path';

/**
 * RS-2 (release 1.5 test run): the GPU encoder download is a SHARED ffmpeg
 * build, so during extraction ffmpeg.exe exists seconds before the DLLs it
 * needs. A status read in that window probed an ffmpeg that could not start,
 * got no encoder at all, and cached that for good: "no supported GPU encoder
 * works on this machine", with Fast / Fastest export and GPU proxies disabled
 * until the cache file was removed by hand.
 *
 * Seams: electron's userData, the download manager and the spawned ffmpeg.
 */
const state = vi.hoisted(() => ({
  userData: '',
  downloads: [] as { id: string; status: string }[],
  enqueue: (async () => {}) as () => Promise<void>,
  /** What a spawned ffmpeg prints and exits with; `code: null` = it could not start. */
  run: (() => ({ code: 0, stdout: '' })) as (args: string[]) => { code: number | null; stdout: string },
  spawns: [] as string[][],
}));

vi.mock('electron', () => ({ app: { getPath: () => state.userData } }));
vi.mock('../../../logging/log-engine', () => ({
  logEngine: { createLogger: () => ({ info: () => {}, warn: () => {}, error: () => {}, debug: () => {} }) },
}));
vi.mock('../download-manager', () => ({
  enqueueDownload: () => state.enqueue(),
  getAllDownloads: () => state.downloads,
}));
vi.mock('../settings', () => ({ getProxyGpuEncoderSetting: async () => undefined }));
vi.mock('child_process', async () => {
  const { EventEmitter } = await import('events');
  return {
    spawn: (_binary: string, args: string[]) => {
      state.spawns.push(args);
      const proc = new EventEmitter() as InstanceType<typeof EventEmitter> & { stdout: InstanceType<typeof EventEmitter> };
      proc.stdout = new EventEmitter();
      const { code, stdout } = state.run(args);
      setImmediate(() => {
        if (stdout) proc.stdout.emit('data', Buffer.from(stdout));
        if (code === null) proc.emit('error', new Error('spawn failed'));
        else proc.emit('close', code);
      });
      return proc;
    },
  };
});

import {
  FFMPEG_FULL_CATALOGUE,
  getFfmpegFullBinary,
  getFfmpegFullDir,
  installFfmpegFull,
  probeProxyEncoders,
} from './ffmpeg-full';

const ENCODERS_OUT = [
  'Encoders:',
  ' V....D h264_nvenc           NVIDIA NVENC H.264 encoder (codec h264)',
  ' V....D h264_qsv             H.264 / AVC (Intel Quick Sync Video acceleration) (codec h264)',
].join('\n');

/** A complete install on a machine where only NVENC opens. */
const nvencOnly = (args: string[]): { code: number | null; stdout: string } =>
  args.includes('-encoders') ? { code: 0, stdout: ENCODERS_OUT } : { code: args.includes('h264_nvenc') ? 0 : 1, stdout: '' };

const exePath = (): string => path.join(getFfmpegFullDir(), FFMPEG_FULL_CATALOGUE.extractedDir, 'bin', 'ffmpeg.exe');
const cachePath = (): string => path.join(getFfmpegFullDir(), 'encoders.json');

async function writeExe(): Promise<void> {
  await fs.mkdir(path.dirname(exePath()), { recursive: true });
  await fs.writeFile(exePath(), 'not a real binary', 'utf-8');
}

async function readCache(): Promise<{ listed: string[]; working: string[] } | null> {
  try {
    return JSON.parse(await fs.readFile(cachePath(), 'utf-8')) as { listed: string[]; working: string[] };
  } catch {
    return null;
  }
}

beforeEach(async () => {
  state.userData = await fs.mkdtemp(path.join(os.tmpdir(), 'ffmpeg-full-'));
  state.downloads = [];
  state.enqueue = async () => {};
  state.run = nvencOnly;
  state.spawns = [];
});

afterEach(async () => {
  await fs.rm(state.userData, { recursive: true, force: true }).catch(() => {});
});

describe('getFfmpegFullBinary', () => {
  it('reports the binary only once nothing is downloading or extracting it', async () => {
    await writeExe();
    state.downloads = [{ id: 'ffmpeg-full', status: 'extracting' }];
    expect(await getFfmpegFullBinary()).toBeNull();
    state.downloads = [{ id: 'ffmpeg-full', status: 'completed' }];
    expect(await getFfmpegFullBinary()).toBe(exePath());
    state.downloads = [];
    expect(await getFfmpegFullBinary()).toBe(exePath());
  });
});

describe('probeProxyEncoders', () => {
  it('does not remember a probe in which ffmpeg could not run', async () => {
    await writeExe();
    state.run = () => ({ code: null, stdout: '' }); // the exe is there, its DLLs are not
    expect(await probeProxyEncoders(exePath())).toMatchObject({ listed: [], working: [] });
    expect(await readCache()).toBeNull();

    state.run = nvencOnly;
    const probe = await probeProxyEncoders(exePath());
    expect(probe.listed).toEqual(['nvenc', 'qsv']);
    expect(probe.working).toEqual(['nvenc']);
    expect((await readCache())?.working).toEqual(['nvenc']);
  });

  it('ignores an empty result an earlier build left in the cache, and probes again', async () => {
    await writeExe();
    await fs.writeFile(cachePath(), JSON.stringify({ listed: [], working: [], probedAt: 'old' }), 'utf-8');
    const probe = await probeProxyEncoders(exePath());
    expect(probe.working).toEqual(['nvenc']);
    expect(state.spawns.length).toBeGreaterThan(0);
    expect((await readCache())?.listed).toEqual(['nvenc', 'qsv']);
  });

  it('serves a real cached result without running ffmpeg, also when no encoder works here', async () => {
    await writeExe();
    await fs.writeFile(cachePath(), JSON.stringify({ listed: ['nvenc'], working: [], probedAt: 'old' }), 'utf-8');
    expect(await probeProxyEncoders(exePath())).toMatchObject({ listed: ['nvenc'], working: [] });
    expect(state.spawns).toEqual([]);
  });
});

describe('installFfmpegFull', () => {
  it.runIf(process.platform === 'win32')(
    'hides the binary while it installs, and drops a probe result written meanwhile',
    async () => {
      let duringInstall: string | null = 'unset';
      state.enqueue = async () => {
        await writeExe(); // the archive is being extracted
        await fs.writeFile(cachePath(), JSON.stringify({ listed: ['nvenc'], working: [], probedAt: 'mid-extract' }), 'utf-8');
        duringInstall = await getFfmpegFullBinary();
      };
      await installFfmpegFull();
      expect(duringInstall).toBeNull();
      expect(await getFfmpegFullBinary()).toBe(exePath());
      expect(await readCache()).toBeNull();
    },
  );
});
