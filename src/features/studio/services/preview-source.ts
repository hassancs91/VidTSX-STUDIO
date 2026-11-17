import type { StudioMediaAsset } from '@shared/types/studio';

/** Which file of an asset the Studio preview plays. */
export type PreviewSource = 'proxy' | 'original';

/**
 * The preview plays an asset's 540p proxy once it is ready, else the original.
 *
 * X128: a proxy is H.264 and has no alpha, so a transparent overlay played
 * from it paints opaque over the tracks below. A WebM that carries
 * transparency (probe.hasAlpha: recorded at import, filled at project load for
 * assets from before 2.0) plays from its original instead: Chromium's video
 * element shows VP8 / VP9 alpha by itself. Any other transparent file (a
 * ProRes 4444 .mov) keeps the rule it had, because Chromium cannot play its
 * original at all.
 */
export function previewSourceOf(asset: Pick<StudioMediaAsset, 'path' | 'probe' | 'proxy'>): PreviewSource {
  if (asset.probe?.hasAlpha === true && /\.webm$/i.test(asset.path)) return 'original';
  return asset.proxy?.status === 'ready' ? 'proxy' : 'original';
}
