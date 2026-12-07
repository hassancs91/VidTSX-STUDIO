import type { RenderCodec } from './ipc/types';

/** The file extension a codec writes. */
export function extensionForCodec(codec: RenderCodec): string {
  switch (codec) {
    case 'vp8':
    case 'vp9':
      return 'webm';
    case 'prores':
      return 'mov';
    case 'gif':
      return 'gif';
    case 'webp':
      return 'webp';
    default:
      return 'mp4';
  }
}

/** The default output for a render: `<dir>/<composition>_<UTC timestamp>.<ext>`. */
export function defaultRenderOutputPath(compositionId: string, videosDir: string, codec: RenderCodec, now: Date = new Date()): string {
  const timestamp = now.toISOString().replace(/[:.]/g, '-').slice(0, 19);
  // Forward slashes work on Windows too, and match what 1.5.3 stored.
  return `${videosDir}/${compositionId}_${timestamp}.${extensionForCodec(codec)}`;
}
