import { spawn } from 'child_process';

/**
 * Audio preparation for chunked cloud transcription (OpenRouter).
 *
 * The app's ffmpeg is Remotion's stripped build: it has NO `segment` muxer
 * (bug O1 — `-f segment -segment_time` failed on every file). It does have the
 * `wav` muxer and the `pcm_s16le` encoder, so we convert the whole input to ONE
 * mono 16 kHz PCM WAV and cut the chunks in TypeScript: exact boundaries, one
 * ffmpeg run, no duration probe.
 */

export const STT_SAMPLE_RATE = 16000;

/** A final remainder shorter than this joins the previous chunk (APIs reject tiny clips). */
const MIN_TAIL_SECONDS = 1;

/** ffmpeg argv: any audio/video file → mono 16 kHz s16le WAV (only muxers the stripped build has). */
export function buildPcmWavArgs(inputPath: string, outputPath: string): string[] {
  return [
    '-hide_banner',
    '-nostdin',
    '-y',
    '-i', inputPath,
    '-vn',
    '-ar', String(STT_SAMPLE_RATE),
    '-ac', '1',
    '-c:a', 'pcm_s16le',
    '-f', 'wav',
    outputPath,
  ];
}

/** Run ffmpeg with `buildPcmWavArgs`; rejects with ffmpeg's stderr tail on failure. */
export async function convertToPcmWav(
  ffmpegExe: string,
  inputPath: string,
  outputPath: string,
  signal: AbortSignal,
): Promise<void> {
  if (signal.aborted) throw new Error('aborted');
  await new Promise<void>((resolve, reject) => {
    const proc = spawn(ffmpegExe, buildPcmWavArgs(inputPath, outputPath), {
      stdio: ['ignore', 'ignore', 'pipe'],
      windowsHide: true,
    });
    const onAbort = () => {
      proc.kill('SIGTERM');
      reject(new Error('aborted'));
    };
    signal.addEventListener('abort', onAbort, { once: true });

    let stderr = '';
    proc.stderr?.on('data', (d: Buffer) => {
      stderr += d.toString();
    });
    proc.on('close', (code) => {
      signal.removeEventListener('abort', onAbort);
      if (code === 0) resolve();
      else reject(new Error(`FFmpeg audio conversion failed with code ${code}: ${stderr.slice(-500)}`));
    });
    proc.on('error', (err) => {
      signal.removeEventListener('abort', onAbort);
      reject(new Error(`Failed to start FFmpeg: ${err.message}`));
    });
  });
}

export interface PcmWav {
  sampleRate: number;
  channels: number;
  bitsPerSample: number;
  /** The `data` chunk's bytes (a view into the source buffer). */
  pcm: Buffer;
}

/**
 * Parse a PCM WAV by walking its RIFF chunks (ffmpeg may put a LIST chunk
 * before `data`, so the data offset is not always 44).
 */
export function parsePcmWav(buf: Buffer): PcmWav {
  if (buf.length < 12 || buf.toString('ascii', 0, 4) !== 'RIFF' || buf.toString('ascii', 8, 12) !== 'WAVE') {
    throw new Error('Not a WAV file');
  }
  let fmt: { format: number; channels: number; sampleRate: number; bitsPerSample: number } | null = null;
  let offset = 12;
  while (offset + 8 <= buf.length) {
    const id = buf.toString('ascii', offset, offset + 4);
    const size = buf.readUInt32LE(offset + 4);
    const body = offset + 8;
    if (id === 'fmt ' && body + 16 <= buf.length) {
      fmt = {
        format: buf.readUInt16LE(body),
        channels: buf.readUInt16LE(body + 2),
        sampleRate: buf.readUInt32LE(body + 4),
        bitsPerSample: buf.readUInt16LE(body + 14),
      };
    } else if (id === 'data') {
      if (!fmt) throw new Error('WAV data chunk before fmt chunk');
      if (fmt.format !== 1) throw new Error(`WAV is not PCM (format ${fmt.format})`);
      // A streamed WAV can carry a 0/oversized data size: take what is there.
      const end = size === 0 || body + size > buf.length ? buf.length : body + size;
      return {
        sampleRate: fmt.sampleRate,
        channels: fmt.channels,
        bitsPerSample: fmt.bitsPerSample,
        pcm: buf.subarray(body, end),
      };
    }
    offset = body + size + (size % 2);
  }
  throw new Error('WAV has no data chunk');
}

/** Byte ranges [start, end) of `pcmLength` cut into `chunkSeconds` pieces on sample boundaries. */
export function planPcmChunks(
  pcmLength: number,
  bytesPerSecond: number,
  blockAlign: number,
  chunkSeconds: number,
): Array<{ start: number; end: number }> {
  const usable = pcmLength - (pcmLength % blockAlign);
  if (usable <= 0) return [];
  const chunkBytes = Math.max(blockAlign, Math.floor((chunkSeconds * bytesPerSecond) / blockAlign) * blockAlign);
  const minTailBytes = MIN_TAIL_SECONDS * bytesPerSecond;
  const ranges: Array<{ start: number; end: number }> = [];
  for (let start = 0; start < usable; start += chunkBytes) {
    ranges.push({ start, end: Math.min(usable, start + chunkBytes) });
  }
  const last = ranges[ranges.length - 1];
  if (ranges.length > 1 && last.end - last.start < minTailBytes) {
    ranges.pop();
    ranges[ranges.length - 1].end = last.end;
  }
  return ranges;
}

/** A standalone 44-byte-header PCM WAV around `pcm`. */
export function makePcmWav(pcm: Buffer, sampleRate: number, channels: number, bitsPerSample: number): Buffer {
  const blockAlign = channels * (bitsPerSample / 8);
  const header = Buffer.alloc(44);
  header.write('RIFF', 0, 'ascii');
  header.writeUInt32LE(36 + pcm.length, 4);
  header.write('WAVE', 8, 'ascii');
  header.write('fmt ', 12, 'ascii');
  header.writeUInt32LE(16, 16);
  header.writeUInt16LE(1, 20);
  header.writeUInt16LE(channels, 22);
  header.writeUInt32LE(sampleRate, 24);
  header.writeUInt32LE(sampleRate * blockAlign, 28);
  header.writeUInt16LE(blockAlign, 32);
  header.writeUInt16LE(bitsPerSample, 34);
  header.write('data', 36, 'ascii');
  header.writeUInt32LE(pcm.length, 40);
  return Buffer.concat([header, pcm]);
}

export interface WavChunk {
  /** Build the complete WAV file for this piece (lazy: one chunk in memory at a time). */
  toWav: () => Buffer;
  /** Start of the piece in the source, seconds. */
  startSeconds: number;
  durationSeconds: number;
}

/** Cut a PCM WAV into standalone WAV chunks of `chunkSeconds` (the last one may be shorter). */
export function splitPcmWav(source: Buffer, chunkSeconds: number): WavChunk[] {
  const wav = parsePcmWav(source);
  const blockAlign = wav.channels * (wav.bitsPerSample / 8);
  if (blockAlign <= 0 || wav.sampleRate <= 0) throw new Error('WAV has an invalid fmt chunk');
  const bytesPerSecond = wav.sampleRate * blockAlign;
  return planPcmChunks(wav.pcm.length, bytesPerSecond, blockAlign, chunkSeconds).map(({ start, end }) => ({
    toWav: () => makePcmWav(wav.pcm.subarray(start, end), wav.sampleRate, wav.channels, wav.bitsPerSample),
    startSeconds: start / bytesPerSecond,
    durationSeconds: (end - start) / bytesPerSecond,
  }));
}
