import { describe, expect, it } from 'vitest';
import { MAX_IMAGE_PROMPT_CHARS, validateImagePrompts } from './image-prompt-validation';

describe('validateImagePrompts (T76)', () => {
  it('accepts a normal prompt with and without a negative prompt', () => {
    expect(validateImagePrompts('a red lighthouse on a rocky coast')).toBeNull();
    expect(validateImagePrompts('a red lighthouse', 'blurry, low quality')).toBeNull();
    expect(validateImagePrompts('x'.repeat(MAX_IMAGE_PROMPT_CHARS))).toBeNull();
  });

  it('treats quotes and SQL words as plain text', () => {
    expect(validateImagePrompts(`"; DROP TABLE images; --`, `' OR 1=1`)).toBeNull();
  });

  it('refuses an over-long prompt with a plain message', () => {
    const err = validateImagePrompts('a red lighthouse, '.repeat(2400));
    expect(err).toMatch(/prompt is too long/i);
    expect(err).not.toMatch(/ENAMETOOLONG|spawn/i);
  });

  it('refuses an over-long negative prompt', () => {
    expect(validateImagePrompts('ok', 'n'.repeat(MAX_IMAGE_PROMPT_CHARS + 1))).toMatch(/negative prompt is too long/i);
  });

  it('refuses prompts that are not text', () => {
    expect(validateImagePrompts(42)).toMatch(/must be text/);
    expect(validateImagePrompts(undefined)).toMatch(/must be text/);
    expect(validateImagePrompts('ok', { a: 1 })).toMatch(/negative prompt must be text/);
  });
});
