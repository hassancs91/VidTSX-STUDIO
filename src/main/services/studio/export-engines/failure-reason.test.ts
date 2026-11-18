import { describe, expect, it } from 'vitest';
import { lastFailureLine } from './failure-reason';

// The text of a real failed mux (X162: the output file was locked by another program). The first
// and the last line are the real ones; the lines between are invented in the shape ffmpeg prints.
const FFMPEG_PERMISSION_DENIED = [
  "ffmpeg exited with code 4294967283: Input #0, matroska,webm, from 'C:\\Temp\\vidtsx-studio\\export\\job\\video.mkv':",
  '  Metadata:',
  '    ENCODER         : Lavf60.16.100',
  '  Duration: 00:00:05.50, start: 0.000000, bitrate: 1627 kb/s',
  '  Stream #0:0: Video: h264 (High), yuv420p(tv, bt709, progressive), 1280x720, 30 fps, 30 tbr, 1k tbn',
  '  Stream #0:1: Audio: pcm_s16le, 48000 Hz, stereo, s16, 1536 kb/s',
  '[out#0/mp4 @ 000001c2a5e0b2c0] Error opening output D:\\exports\\studio-demo.mp4: Permission denied',
  'Error opening output file D:\\exports\\studio-demo.mp4.',
  'Error opening output files: Permission denied',
].join('\n');

describe('lastFailureLine', () => {
  it("gives ffmpeg's last line, not its input listing or its exit code", () => {
    expect(lastFailureLine(FFMPEG_PERMISSION_DENIED)).toBe('Error opening output files: Permission denied');
  });

  it('skips empty and blank lines at the end', () => {
    expect(lastFailureLine(`${FFMPEG_PERMISSION_DENIED}\n`)).toBe('Error opening output files: Permission denied');
    expect(lastFailureLine(`${FFMPEG_PERMISSION_DENIED}\n\n   \n\t\n`)).toBe('Error opening output files: Permission denied');
  });

  it('reads Windows line ends and a progress line that ends in a bare carriage return', () => {
    expect(lastFailureLine('Input #0, wav, from audio.wav:\r\nframe=  165 fps= 41\rInvalid argument\r\n')).toBe('Invalid argument');
  });

  it('gives a single-line error whole, without the space around it', () => {
    expect(lastFailureLine('The finished file lost its audio track in the mux.')).toBe('The finished file lost its audio track in the mux.');
    expect(lastFailureLine('  ffmpeg exited with code 1  ')).toBe('ffmpeg exited with code 1');
  });

  it('cuts a very long single line to 300 characters, the last one an ellipsis', () => {
    const long = `ffmpeg exited with code 1: ${'x'.repeat(2000)}`;
    const line = lastFailureLine(long);
    expect(line).toHaveLength(300);
    expect(line).toBe(`${long.slice(0, 299)}…`);
    expect(lastFailureLine('y'.repeat(300))).toBe('y'.repeat(300)); // exactly at the limit: whole
  });

  it('takes another limit when one is given', () => {
    expect(lastFailureLine('first\nabcdefghij', 5)).toBe('abcd…');
  });

  it('gives an empty text for an empty or blank failure', () => {
    expect(lastFailureLine('')).toBe('');
    expect(lastFailureLine(' \n\r\n ')).toBe('');
  });
});
