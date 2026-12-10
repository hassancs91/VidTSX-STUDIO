// X1 (GPU e2e bug-fix run): the LLM key rows can remove a saved key. The
// renderer only ever sends an intent (`removeApiKey`), never a saved key.
import { describe, expect, it } from 'vitest';
import type { LlmProviderConfig } from '../ipc/types';
import { llmKeyIntent } from './llm-key-intent';

const TYPED = 'fake-test-key-not-real-0003';

const saved: LlmProviderConfig = {
  id: 'claude-api',
  name: 'Claude (API Key)',
  type: 'agent-sdk',
  authMode: 'api-key',
  hasApiKey: true,
  defaultModel: 'claude-sonnet',
  enabled: true,
};

describe('llmKeyIntent', () => {
  it('Remove marks a saved key for removal without holding any key', () => {
    const p = { ...saved, ...llmKeyIntent.remove() };
    expect(p.removeApiKey).toBe(true);
    expect(p.apiKey).toBe('');
    expect(llmKeyIntent.isRemoving(p)).toBe(true);
    expect(llmKeyIntent.hasKey(p)).toBe(false);
  });

  it('typing a new key cancels a pending removal', () => {
    const p = { ...saved, ...llmKeyIntent.remove(), ...llmKeyIntent.type(TYPED) };
    expect(p.removeApiKey).toBe(false);
    expect(llmKeyIntent.isRemoving(p)).toBe(false);
    expect(llmKeyIntent.hasKey(p)).toBe(true);
  });

  it('a saved key with an empty field still counts as a key (empty = keep)', () => {
    const p = { ...saved, ...llmKeyIntent.type('') };
    expect(llmKeyIntent.hasKey(p)).toBe(true);
    expect(llmKeyIntent.isRemoving(p)).toBe(false);
  });

  it('settle after save: removal → no key; typed key → saved and dropped from the renderer', () => {
    const removed = llmKeyIntent.settle({ ...saved, ...llmKeyIntent.remove() });
    expect(removed.hasApiKey).toBe(false);
    expect(removed).not.toHaveProperty('removeApiKey');
    expect(removed).not.toHaveProperty('apiKey');

    const replaced = llmKeyIntent.settle({ ...saved, hasApiKey: false, ...llmKeyIntent.type(TYPED) });
    expect(replaced.hasApiKey).toBe(true);
    expect(replaced).not.toHaveProperty('apiKey');
    expect(JSON.stringify(replaced)).not.toContain(TYPED);

    const untouched = llmKeyIntent.settle(saved);
    expect(untouched.hasApiKey).toBe(true);
  });
});
