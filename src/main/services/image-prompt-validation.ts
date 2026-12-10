/**
 * Checks an image prompt and negative prompt for type and size before any
 * engine starts (T76). The cap matches the Image Studio's save limit and keeps
 * both prompts together well under Windows' 32,767-character command line,
 * which the local engine (sd-cli) receives them on.
 */

export const MAX_IMAGE_PROMPT_CHARS = 10_000;

/** Returns a plain error message for bad input, or null when both prompts are fine. */
export function validateImagePrompts(prompt: unknown, negativePrompt?: unknown): string | null {
  if (typeof prompt !== 'string') {
    return 'The prompt must be text.';
  }
  if (prompt.length > MAX_IMAGE_PROMPT_CHARS) {
    return `The prompt is too long (${prompt.length.toLocaleString('en-US')} characters). Keep it under ${MAX_IMAGE_PROMPT_CHARS.toLocaleString('en-US')} characters.`;
  }
  if (negativePrompt === undefined || negativePrompt === null) {
    return null;
  }
  if (typeof negativePrompt !== 'string') {
    return 'The negative prompt must be text.';
  }
  if (negativePrompt.length > MAX_IMAGE_PROMPT_CHARS) {
    return `The negative prompt is too long (${negativePrompt.length.toLocaleString('en-US')} characters). Keep it under ${MAX_IMAGE_PROMPT_CHARS.toLocaleString('en-US')} characters.`;
  }
  return null;
}
