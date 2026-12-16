// Colours and labels the canvas, palette and thumbnail share for the shared
// port and node vocabulary (`@shared/types/flows`). Data only.
//
// The colour values are the Prism data-type palette (internal/ui-v2/
// PRISM_RESTYLE_PLAN.md section 4). They are literals on purpose: the
// thumbnail is an SVG data URL and React Flow takes some as attributes, so
// neither can read a CSS variable. text = accent-blue, image = accent-lilac,
// audio = accent-amber; the other six have no app token.

import type { DataType, NodeCategory } from '@shared/types/flows';

export const DATA_TYPE_COLOR: Record<DataType, string> = {
  text: '#7cc8ff',
  image: '#b79cff',
  images: '#ff8fc4',
  video: '#5eead4',
  videos: '#4fd1c5',
  audio: '#ffb86b',
  composition: '#ff9d6b',
  transcript: '#67e8f9',
  number: '#8f98ad',
};

export const DATA_TYPE_LABEL: Record<DataType, string> = {
  text: 'Text',
  image: 'Image',
  images: 'Images (multiple)',
  video: 'Video',
  videos: 'Videos (multiple)',
  audio: 'Audio',
  composition: 'Composition',
  transcript: 'Transcript',
  number: 'Number',
};

/** Palette order. */
export const CATEGORY_ORDER: NodeCategory[] = [
  'input',
  'text',
  'image',
  'video',
  'audio',
  'composition',
  'library',
  'agent',
];

export const CATEGORY_LABELS: Record<NodeCategory, string> = {
  input: 'Inputs',
  text: 'Text',
  image: 'Images',
  video: 'Video',
  audio: 'Audio',
  composition: 'Compositions',
  library: 'Library',
  agent: 'Agents',
};

export const CATEGORY_FILL: Record<NodeCategory, string> = {
  input: '#7cc8ff',
  text: '#7cc8ff',
  image: '#b79cff',
  video: '#5eead4',
  audio: '#ffb86b',
  composition: '#ff9d6b',
  library: '#8f98ad',
  agent: '#ff8fc4',
};

/** The gate name on a `needs` chip, e.g. `image-provider` → "image provider". */
export function needLabel(need: string): string {
  return need.replace(/-/g, ' ');
}
