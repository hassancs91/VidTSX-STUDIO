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

/** A composition id as a safe file-name part: no path parts, no characters
 *  Windows refuses, never empty (T96). */
export function safeFileStem(compositionId: string): string {
  const stem = compositionId
    .replace(/[^A-Za-z0-9 _-]/g, '_')
    .replace(/^[\s_.-]+|[\s.]+$/g, '')
    .slice(0, 80);
  return stem || 'render';
}

/** The default output for a render: `<dir>/<composition>_<UTC timestamp>.<ext>`.
 *  The timestamp runs to the millisecond, so two jobs added in one second get
 *  two names; main also steps around names that are taken (unique-output-path). */
export function defaultRenderOutputPath(compositionId: string, videosDir: string, codec: RenderCodec, now: Date = new Date()): string {
  const timestamp = now.toISOString().replace(/[:.]/g, '-').slice(0, 23);
  // Forward slashes work on Windows too, and match what 1.5.3 stored.
  return `${videosDir}/${safeFileStem(compositionId)}_${timestamp}.${extensionForCodec(codec)}`;
}
