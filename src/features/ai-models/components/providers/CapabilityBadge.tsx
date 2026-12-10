import { StatusBadge } from '@shared/components';

type CapabilityTone = 'info' | 'neutral';

// What a key unlocks is a classification, so the four main capabilities take
// the badge set's lilac `info` tone (the same as the model-family chips); any
// other label ("Decisions", "Sound & music") stays the plain outline. This is
// the one place to change which tone a capability gets.
const CAPABILITY_TONE: Record<string, CapabilityTone> = {
  Images: 'info',
  Video: 'info',
  LLMs: 'info',
  Transcription: 'info',
};

/**
 * Tiny tag showing what a provider's key unlocks (Images / Video /
 * LLMs / Transcription) — capability is expressed per row, not by splitting
 * the page into per-category sections.
 */
export function CapabilityBadge({ label }: { label: string }) {
  return <StatusBadge tone={CAPABILITY_TONE[label] ?? 'neutral'}>{label}</StatusBadge>;
}
