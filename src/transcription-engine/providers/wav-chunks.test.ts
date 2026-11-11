import { describe, expect, it } from 'vitest';
import { execFileSync } from 'child_process';
import { existsSync } from 'fs';
import fs from 'fs/promises';
import os from 'os';
import path from 'path';
import {
  buildPcmWavArgs,
  convertToPcmWav,
  makePcmWav,
  parsePcmWav,
  planPcmChunks,
  splitPcmWav,
} from './wav-chunks';

/** The ffmpeg the app runs in dev (Remotion's stripped build). */
const APP_FFMPEG = path.join(
  process.cwd(),
  'node_modules',
  '@remotion',
  'compositor-win32-x64-msvc',
  'ffmpeg.exe',
);

const BPS = 16000 * 2; // mono s16le 16 kHz

/** `seconds` of mono 16 kHz PCM whose sample i = i mod 32768 (to check contiguity). */
function rampPcm(seconds: number): Buffer {
  const samples = Math.round(seconds * 16000);
  const pcm = Buffer.alloc(samples * 2);
  for (let i = 0; i < samples; i++) pcm.writeInt16LE(i % 32768, i * 2);
  return pcm;
}

/** A WAV like ffmpeg writes it: a LIST/INFO chunk between fmt and data. */
function wavWithList(pcm: Buffer): Buffer {
  const plain = makePcmWav(pcm, 16000, 1, 16);
  const list = Buffer.concat([Buffer.from('LIST', 'ascii'), Buffer.alloc(4), Buffer.from('INFOISFT', 'ascii'), Buffer.alloc(7)]);
  list.writeUInt32LE(list.length - 8, 4); // 19: odd size → one pad byte follows
  const out = Buffer.concat([plain.subarray(0, 36), list, Buffer.alloc(1), plain.subarray(36)]);
  out.writeUInt32LE(out.length - 8, 4);
  return out;
}

describe('buildPcmWavArgs', () => {
  it('uses only the wav muxer the stripped ffmpeg has — never the segment muxer (O1)', () => {
    const args = buildPcmWavArgs('C:\\My Media\\panel 5min.m4a', 'C:\\tmp\\audio.wav');
    expect(args).not.toContain('segment');
    expect(args.some((a) => a.startsWith('-segment'))).toBe(false);
    expect(args).toEqual([
      '-hide_banner', '-nostdin', '-y',
      '-i', 'C:\\My Media\\panel 5min.m4a',
      '-vn', '-ar', '16000', '-ac', '1', '-c:a', 'pcm_s16le', '-f', 'wav',
      'C:\\tmp\\audio.wav',
    ]);
  });
});

describe('parsePcmWav', () => {
  it('walks past a LIST chunk (with its pad byte) to the data chunk', () => {
    const pcm = rampPcm(0.5);
    const wav = parsePcmWav(wavWithList(pcm));
    expect(wav).toMatchObject({ sampleRate: 16000, channels: 1, bitsPerSample: 16 });
    expect(wav.pcm.equals(pcm)).toBe(true);
  });

  it('rejects a non-WAV and a WAV without data', () => {
    expect(() => parsePcmWav(Buffer.from('ID3 not a wav file'))).toThrow('Not a WAV file');
    expect(() => parsePcmWav(makePcmWav(Buffer.alloc(0), 16000, 1, 16).subarray(0, 36))).toThrow('no data chunk');
  });
});

describe('planPcmChunks', () => {
  it('cuts 250 s into 120 + 120 + 10', () => {
    const ranges = planPcmChunks(250 * BPS, BPS, 2, 120);
    expect(ranges.map((r) => (r.end - r.start) / BPS)).toEqual([120, 120, 10]);
    expect(ranges[1].start).toBe(ranges[0].end);
  });

  it('joins a sub-second tail to the previous chunk', () => {
    const ranges = planPcmChunks(240.5 * BPS, BPS, 2, 120);
    expect(ranges.map((r) => (r.end - r.start) / BPS)).toEqual([120, 120.5]);
  });

  it('keeps a short file as one chunk, drops a dangling odd byte, and plans nothing for no audio', () => {
    expect(planPcmChunks(0.4 * BPS + 1, BPS, 2, 120)).toEqual([{ start: 0, end: 0.4 * BPS }]);
    expect(planPcmChunks(0, BPS, 2, 120)).toEqual([]);
    expect(planPcmChunks(1, BPS, 2, 120)).toEqual([]);
  });
});

describe('splitPcmWav', () => {
  it('produces standalone WAVs whose samples continue across chunk edges', () => {
    const pcm = rampPcm(5);
    const chunks = splitPcmWav(wavWithList(pcm), 2);
    expect(chunks.map((c) => [c.startSeconds, c.durationSeconds])).toEqual([[0, 2], [2, 2], [4, 1]]);
    const rejoined = Buffer.concat(chunks.map((c) => parsePcmWav(c.toWav()).pcm));
    expect(rejoined.equals(pcm)).toBe(true);
    const first = chunks[0].toWav();
    expect(first.length).toBe(44 + 2 * BPS);
    expect(first.readUInt32LE(4)).toBe(first.length - 8);
  });
});

describe.skipIf(!existsSync(APP_FFMPEG))('with the app\'s real (stripped) ffmpeg', () => {
  it('converts an AAC file and splits it into 120 s chunks', async () => {
    const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'vidtsx-wav-chunks-'));
    try {
      const input = path.join(dir, 'tone 250s.m4a');
      execFileSync(APP_FFMPEG, [
        '-hide_banner', '-nostdin', '-y', '-f', 'lavfi', '-i', 'sine=frequency=440:duration=250',
        '-c:a', 'aac', '-f', 'mp4', input,
      ], { stdio: 'ignore', windowsHide: true });

      const out = path.join(dir, 'audio.wav');
      await convertToPcmWav(APP_FFMPEG, input, out, new AbortController().signal);
      const chunks = splitPcmWav(await fs.readFile(out), 120);

      expect(chunks).toHaveLength(3);
      expect(chunks[0].durationSeconds).toBe(120);
      expect(chunks[1].startSeconds).toBe(120);
      expect(chunks[2].durationSeconds).toBeCloseTo(10, 1);
      const wav = parsePcmWav(chunks[2].toWav());
      expect(wav).toMatchObject({ sampleRate: 16000, channels: 1, bitsPerSample: 16 });
    } finally {
      await fs.rm(dir, { recursive: true, force: true });
    }
  }, 30_000);

  it('rejects with ffmpeg\'s message when the input is unreadable', async () => {
    const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'vidtsx-wav-chunks-'));
    try {
      const bad = path.join(dir, 'bad.m4a');
      await fs.writeFile(bad, 'not audio');
      await expect(
        convertToPcmWav(APP_FFMPEG, bad, path.join(dir, 'audio.wav'), new AbortController().signal),
      ).rejects.toThrow('FFmpeg audio conversion failed');
    } finally {
      await fs.rm(dir, { recursive: true, force: true });
    }
  }, 30_000);
});
