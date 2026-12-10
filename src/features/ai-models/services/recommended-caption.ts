/** What the "Tested" chip on a recommended video model means. */
const TESTED_NOTE = 'Tested marks a model a release pass generated a clip from on a supported machine.';

/**
 * The caption under "Recommended" on AI Models → Video.
 *
 * It never names how many models are listed (the panel shows its own count),
 * so a catalogue change cannot leave a stale number behind. The order of the
 * list is only mentioned when there is more than one row to order, and an
 * empty list gets no caption: the panel shows its own empty line.
 */
export function recommendedCaption(count: number): string | undefined {
  if (count <= 0) return undefined;
  if (count === 1) return TESTED_NOTE;
  return `Picks across hardware tiers, smallest first. ${TESTED_NOTE}`;
}
