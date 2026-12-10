import type { VideoResolution } from '@shared/presets/video-models';
import type { VideoModelMeta } from '../../local-video-engine/types';

/**
 * The resolution choice a local model publishes (X85): the labels of the sizes
 * its catalogue entry states, default first. Only an entry with more than one
 * size publishes any, so a one-size model draws no Resolution row.
 */
export function localResolutionsFor(meta: Pick<VideoModelMeta, 'sizes'>): VideoResolution[] | undefined {
  const sizes = meta.sizes ?? [];
  return sizes.length > 1 ? sizes.map((size) => size.label) : undefined;
}

/**
 * The landscape size a request's resolution stands for. No resolution, or one
 * the model does not list, gives the catalogue default: the behaviour before X85.
 */
export function sizeForResolution(
  meta: Pick<VideoModelMeta, 'defaults' | 'sizes'>,
  resolution: string | undefined,
): { width: number; height: number } {
  const chosen = resolution ? meta.sizes?.find((size) => size.label === resolution) : undefined;
  const { width, height } = chosen ?? meta.defaults;
  return { width, height };
}
