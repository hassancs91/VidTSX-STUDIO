/**
 * T85: MOSS-Image feeds every prompt token into the transformer's attention, so
 * its time per step grows with the prompt. Measured on the T4 (12 steps, 1024 px):
 * 48 characters ≈ 5.5 s per step, 8,000 characters ≈ 28 s per step (≈ 5×).
 * Image Studio warns before Generate once a prompt is long enough to matter.
 */

/** Below this many characters the slowdown is small enough to leave unsaid. */
export const LONG_PROMPT_CHARS = 1500;

/** Time factor for a prompt of `chars` characters, from the two T4 measurements (linear). */
export function promptSlowdownFactor(chars: number): number {
  return 1 + (4.1 * Math.max(0, chars)) / 8000;
}

/**
 * The hint under the prompt box, or null. `slowWithLongPrompt` comes from the
 * selected model (only local MOSS-Image models set it).
 */
export function longPromptHint(prompt: string, slowWithLongPrompt: boolean | undefined): string | null {
  const chars = prompt.trim().length;
  if (!slowWithLongPrompt || chars < LONG_PROMPT_CHARS) return null;
  const factor = Math.round(promptSlowdownFactor(chars) * 2) / 2;
  return `Long prompt (${chars.toLocaleString('en-US')} characters): this model gets slower as the prompt grows. ` +
    `Expect about ${factor}× the usual time. Shorten the prompt to keep it fast.`;
}
