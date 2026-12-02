// A cloud model's line in Transcribe's Model select (RPS-3, 1.5 paid smoke):
// a model with no word timestamps says so in the list itself, so the user
// learns it before choosing it, not from the note after a paid run.

import type { SttCatalogEntry } from '@shared/presets/stt-models';

export function cloudModelOptionLabel(entry: Pick<SttCatalogEntry, 'name' | 'priceText' | 'features'>): string {
  const price = entry.priceText ? ` · ${entry.priceText}` : '';
  const timing = entry.features.wordTimestamps ? '' : ' · text only, no timings';
  return `${entry.name}${price}${timing}`;
}
