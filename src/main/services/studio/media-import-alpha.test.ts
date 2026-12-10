import { EventEmitter } from 'events';
import { describe, expect, it, vi } from 'vitest';

// X126: probeMedia records whether a VIDEO file carries transparency, so the
// export can ask Remotion for frames with alpha for that clip only.

const ffprobe = vi.hoisted(() => ({ json: '' }));

vi.mock('child_process', async (importOriginal) => {
  const actual = await importOriginal<typeof import('child_process')>();
  return {
    ...actual,
    spawn: vi.fn(() => {
      const proc = Object.assign(new EventEmitter(), {
        stdout: new EventEmitter(),
        stderr: new EventEmitter(),
      });
      setImmediate(() => {
        proc.stdout.emit('data', Buffer.from(ffprobe.json));
        proc.emit('close', 0);
      });
      return proc;
    }),
  };
});
vi.mock('@remotion/renderer', () => ({ RenderInternals: { getExecutablePath: () => 'ffprobe.exe' } }));
vi.mock('../../utils/paths', () => ({ getRemotionBinariesDir: () => 'binaries' }));

import { probeMedia } from './media-import';

function setProbe(streams: object[], duration: string): void {
  ffprobe.json = JSON.stringify({ streams, format: { duration } });
}

describe('probeMedia — a video file\'s transparency (X126)', () => {
  it('a VP9 WebM tagged alpha_mode=1 is recorded as hasAlpha: true', async () => {
    setProbe(
      [
        { codec_type: 'video', codec_name: 'vp9', width: 864, height: 486, pix_fmt: 'yuv420p', r_frame_rate: '30/1', tags: { alpha_mode: '1' } },
        { codec_type: 'audio', codec_name: 'opus' },
      ],
      '4.008000',
    );
    const probe = await probeMedia('C:/overlay.webm', 'video');
    expect(probe).toEqual({ duration: 4.008, width: 864, height: 486, fps: 30, hasAudio: true, codec: 'vp9', hasAlpha: true });
  });

  it('ordinary footage is recorded as hasAlpha: false, so the export never probes it again', async () => {
    setProbe(
      [
        { codec_type: 'video', codec_name: 'h264', width: 1280, height: 720, pix_fmt: 'yuv420p', r_frame_rate: '30/1', tags: { language: 'und' } },
        { codec_type: 'audio', codec_name: 'aac' },
      ],
      '6.000000',
    );
    const probe = await probeMedia('C:/src.mp4', 'video');
    expect(probe).toEqual({ duration: 6, width: 1280, height: 720, fps: 30, hasAudio: true, codec: 'h264', hasAlpha: false });
  });

  it('an audio or an image asset carries no flag at all', async () => {
    setProbe([{ codec_type: 'audio', codec_name: 'aac' }], '3.000000');
    expect('hasAlpha' in (await probeMedia('C:/voice.m4a', 'audio'))).toBe(false);
    setProbe([{ codec_type: 'video', codec_name: 'png', width: 64, height: 64, pix_fmt: 'rgba' }], '0.040000');
    expect('hasAlpha' in (await probeMedia('C:/logo.png', 'image'))).toBe(false);
  });
});
