/**
 * T85: MOSS-Image feeds every prompt token into the transformer's attention, so
 * its time per step grows with the prompt. T91 re-timed it on the T4 (1024 px, per step
 * from 12-step minus 4-step runs): 80 characters ≈ 6.5 s per step, 8,000 characters
 * ≈ 8.85 s per step (≈ 1.36×). See internal/release-1.6/moss-image-measurements.md
 * "Prompt length"; worker 15's earlier ≈ 5× run did not reproduce.
 * Image Studio warns before Generate once a prompt is long enough to matter.
 */

/** Below this many characters the slowdown is small enough to leave unsaid. */
export const LONG_PROMPT_CHARS = 1500;

/** Extra time per step at 8,000 characters, measured on the T4 (8.85 s / 6.5 s). */
const EXTRA_AT_8000_CHARS = 0.36;

/** Time factor for a prompt of `chars` characters: linear from 1× (short) to ≈ 1.36× at 8,000. */
export function promptSlowdownFactor(chars: number): number {
  return 1 + (EXTRA_AT_8000_CHARS * Math.max(0, chars)) / 8000;
}

/**
 * The hint under the prompt box, or null. `slowWithLongPrompt` comes from the
 * selected model (only local MOSS-Image models set it).
 */
export function longPromptHint(prompt: string, slowWithLongPrompt: boolean | undefined): string | null {
  const chars = prompt.trim().length;
  if (!slowWithLongPrompt || chars < LONG_PROMPT_CHARS) return null;
  const factor = Math.round(promptSlowdownFactor(chars) * 10) / 10;
  return `Long prompt (${chars.toLocaleString('en-US')} characters): this model gets slower as the prompt grows. ` +
    `Expect about ${factor}× the usual time. Shorten the prompt to keep it fast.`;
}
