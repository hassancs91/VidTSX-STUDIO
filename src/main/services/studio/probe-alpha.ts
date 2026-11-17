/**
 * Does a video stream carry transparency? (X126)
 *
 * Read from what ffprobe states, never from the file extension:
 * - a pixel format with an alpha plane (ProRes 4444 is `yuva444p10le`, a PNG
 *   codec stream is `rgba`, ...);
 * - the Matroska stream tag `alpha_mode=1`. A VP8 / VP9 WebM keeps its alpha in
 *   a side channel, so ffprobe reports the plain `yuv420p` and the tag is the
 *   only sign. That is what a template overlay rendered by the app looks like.
 *
 * Pure.
 */
export interface AlphaProbeStream {
  pix_fmt?: string;
  tags?: Record<string, string | undefined>;
}

const ALPHA_PIX_FMT = /^(yuva|gbrap|rgba|bgra|argb|abgr|ayuv|vuya|ya8|ya16)/;

export function streamHasAlpha(stream: AlphaProbeStream | undefined): boolean {
  if (!stream) return false;
  if (stream.pix_fmt && ALPHA_PIX_FMT.test(stream.pix_fmt.toLowerCase())) return true;
  for (const [key, value] of Object.entries(stream.tags ?? {})) {
    if (key.toLowerCase() === 'alpha_mode' && String(value).trim() === '1') return true;
  }
  return false;
}
