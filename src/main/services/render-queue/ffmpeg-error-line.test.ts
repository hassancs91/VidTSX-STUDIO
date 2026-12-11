import { describe, expect, it } from 'vitest';
import { ffmpegErrorLine, isFfmpegLog } from './ffmpeg-error-line';

// The failed render of 2026-12-09 (job 6d65ad26), trimmed: Remotion's error
// was ffmpeg's whole output, and the Queue row showed only its first line.
const NVENC_FAILURE = [
  'ffmpeg version n7.1 Copyright (c) 2000-2024 the FFmpeg developers',
  '  built with gcc 10-win32 (GCC) 20220113',
  "  configuration: --prefix=remotion --target-os=mingw32 --disable-encoders --enable-encoder=h264_nvenc --disable-debug",
  '  libavutil      59. 39.100 / 59. 39.100',
  '[mjpeg @ 00000264f72b3f80] EOI missing, emulating',
  "Input #0, image2pipe, from 'fd:':",
  '  Duration: N/A, bitrate: N/A',
  '  Stream #0:0: Video: mjpeg, yuvj420p(pc, bt470bg/unknown/unknown), 640x360 [SAR 1:1 DAR 16:9], 30 fps, 30 tbr, 30 tbn',
  'Stream mapping:',
  '  Stream #0:0 -> #0:0 (mjpeg (native) -> h264 (h264_nvenc))',
  '[swscaler @ 00000264f91b26c0] deprecated pixel format used, make sure you did set range correctly',
  '[h264_nvenc @ 00000264f72d8440] Cannot load nvcuda.dll',
  '[vost#0:0/h264_nvenc @ 00000264f72b8700] Error while opening encoder - maybe incorrect parameters such as bit_rate, rate, width or height.',
  '[vf#0:0 @ 00000264f72b8bc0] Error sending frames to consumers: Operation not permitted',
  '[vost#0:0/h264_nvenc @ 00000264f72b8700] Could not open encoder before EOF',
  '[out#0/mp4 @ 00000264f72cba80] Nothing was written into output file, because at least one of its streams received no packets.',
  'frame=    0 fps=0.0 q=0.0 Lsize=       0KiB time=N/A bitrate=N/A speed=N/A    ',
  'Conversion failed!',
  '',
].join('\r\n');

describe('isFfmpegLog', () => {
  it('knows ffmpeg\'s output by its version banner', () => {
    expect(isFfmpegLog(NVENC_FAILURE.split(/\r?\n/))).toBe(true);
    expect(isFfmpegLog(['', 'ffmpeg version 6.0'])).toBe(true);
  });

  it('does not take other errors for ffmpeg\'s', () => {
    expect(isFfmpegLog(['Could not find composition with ID Intro'])).toBe(false);
    expect(isFfmpegLog(['Error: ffmpeg version mismatch'])).toBe(false);
    expect(isFfmpegLog([])).toBe(false);
  });
});

describe('ffmpegErrorLine', () => {
  it('finds the cause, not the banner, a warning or a follow-on line', () => {
    expect(ffmpegErrorLine(NVENC_FAILURE.split(/\r?\n/))).toBe('h264_nvenc: Cannot load nvcuda.dll');
  });

  it('keeps a line with no component prefix as it is', () => {
    const lines = ['ffmpeg version n7.1', "Unknown encoder 'libfoo'", 'Conversion failed!'];
    expect(ffmpegErrorLine(lines)).toBe("Unknown encoder 'libfoo'");
  });

  it('falls back to the last meaningful line, and to null for a banner alone', () => {
    expect(ffmpegErrorLine(['ffmpeg version n7.1', '  libavutil 59. 39.100', 'Conversion failed!'])).toBe('Conversion failed!');
    expect(ffmpegErrorLine(['ffmpeg version n7.1', ''])).toBeNull();
  });
});
