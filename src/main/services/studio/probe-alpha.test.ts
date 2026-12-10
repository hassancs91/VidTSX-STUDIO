import { describe, expect, it } from 'vitest';
import { streamHasAlpha } from './probe-alpha';

// Real output of the bundled ffprobe (`-print_format json -show_streams`), video
// stream only, `disposition` left out. Files of the release-2.0 run:
// overlay.webm = the built-in lower-third template rendered to a transparent
// WebM (93 % of its middle frame has alpha 0); src.mp4 = ordinary footage.
const overlayWebm = {
  index: 0,
  codec_name: 'vp9',
  codec_long_name: 'unknown',
  profile: '0',
  codec_type: 'video',
  codec_tag_string: '[0][0][0][0]',
  codec_tag: '0x0000',
  width: 864,
  height: 486,
  coded_width: 864,
  coded_height: 486,
  closed_captions: 0,
  film_grain: 0,
  has_b_frames: 0,
  sample_aspect_ratio: '1:1',
  display_aspect_ratio: '16:9',
  pix_fmt: 'yuv420p',
  level: -99,
  color_range: 'tv',
  field_order: 'progressive',
  refs: 1,
  r_frame_rate: '30/1',
  avg_frame_rate: '30/1',
  time_base: '1/1000',
  start_pts: 0,
  start_time: '0.000000',
  tags: { alpha_mode: '1', ENCODER: 'Lavc61.19.100 libvpx-vp9', DURATION: '00:00:04.000000000' },
};
const srcMp4 = {
  index: 0,
  codec_name: 'h264',
  codec_long_name: 'unknown',
  profile: '100',
  codec_type: 'video',
  codec_tag_string: 'avc1',
  codec_tag: '0x31637661',
  width: 1280,
  height: 720,
  coded_width: 1280,
  coded_height: 720,
  closed_captions: 0,
  film_grain: 0,
  has_b_frames: 2,
  pix_fmt: 'yuv420p',
  level: 31,
  chroma_location: 'left',
  field_order: 'progressive',
  refs: 1,
  is_avc: 'true',
  nal_length_size: '4',
  id: '0x1',
  r_frame_rate: '30/1',
  avg_frame_rate: '30/1',
  time_base: '1/15360',
  start_pts: 0,
  start_time: '0.000000',
  duration_ts: 92160,
  duration: '6.000000',
  bit_rate: '37745',
  bits_per_raw_sample: '8',
  nb_frames: '180',
  extradata_size: 46,
  tags: { language: 'und', handler_name: 'VideoHandler', vendor_id: '[0][0][0][0]', encoder: 'Lavc61.19.100 libx264' },
};

describe('streamHasAlpha (X126)', () => {
  it('a VP9 WebM with alpha: the pixel format says yuv420p, the alpha_mode tag says it', () => {
    expect(overlayWebm.pix_fmt).toBe('yuv420p');
    expect(streamHasAlpha(overlayWebm)).toBe(true);
  });

  it('an ordinary h264 mp4 has none', () => {
    expect(streamHasAlpha(srcMp4)).toBe(false);
  });

  it('a pixel format with an alpha plane counts on its own', () => {
    for (const fmt of ['yuva420p', 'yuva444p10le', 'yuva444p12le', 'rgba', 'bgra', 'argb', 'gbrap', 'gbrap10le', 'ya8', 'rgba64le']) {
      expect(streamHasAlpha({ pix_fmt: fmt }), fmt).toBe(true);
    }
  });

  it('opaque pixel formats do not', () => {
    for (const fmt of ['yuv420p', 'yuvj420p', 'yuv422p10le', 'yuv444p10le', 'nv12', 'rgb24', 'bgr24', 'rgb0', 'gbrp', 'gray', 'pal8']) {
      expect(streamHasAlpha({ pix_fmt: fmt }), fmt).toBe(false);
    }
  });

  it('the tag is matched whatever its case, and only the value 1 counts', () => {
    expect(streamHasAlpha({ pix_fmt: 'yuv420p', tags: { ALPHA_MODE: '1' } })).toBe(true);
    expect(streamHasAlpha({ pix_fmt: 'yuv420p', tags: { alpha_mode: '0' } })).toBe(false);
    expect(streamHasAlpha({ pix_fmt: 'yuv420p', tags: { alpha_mode: undefined } })).toBe(false);
    expect(streamHasAlpha({ pix_fmt: 'yuv420p', tags: {} })).toBe(false);
  });

  it('no picture stream at all is opaque', () => {
    expect(streamHasAlpha(undefined)).toBe(false);
    expect(streamHasAlpha({})).toBe(false);
  });
});
