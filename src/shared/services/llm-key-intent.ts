import type { LlmProviderConfig } from '../ipc/types';

/**
 * The renderer's side of a per-provider LLM key (bugs S1 + X1). The renderer
 * never holds a saved key: it sees `hasApiKey`, may hold a key the user just
 * typed (`apiKey`), and may ask main to delete the saved one (`removeApiKey`).
 * Main applies these on save (`llmProviderKeys.withStoredKey`).
 */
export const llmKeyIntent = {
  /** A key the user just typed (not yet saved). */
  hasDraft(provider: LlmProviderConfig): boolean {
    return Boolean(provider.apiKey && provider.apiKey.trim());
  },

  /** The saved key is marked for removal and no new key was typed. */
  isRemoving(provider: LlmProviderConfig): boolean {
    return Boolean(provider.removeApiKey) && !llmKeyIntent.hasDraft(provider);
  },

  /** The row will have a key after save: a typed key, or a saved one not being removed. */
  hasKey(provider: LlmProviderConfig): boolean {
    return llmKeyIntent.hasDraft(provider) || (Boolean(provider.hasApiKey) && !provider.removeApiKey);
  },

  /** Updates for "Remove": drop any typed key, ask main to delete the saved one. */
  remove(): Partial<LlmProviderConfig> {
    return { apiKey: '', removeApiKey: true };
  },

  /** Updates for typing in the key field: a new key cancels a pending removal. */
  type(value: string): Partial<LlmProviderConfig> {
    return { apiKey: value, removeApiKey: false };
  },

  /**
   * The provider as main now stores it, after a successful save: a typed key
   * became a saved key (and leaves the renderer), a removal took effect.
   */
  settle(provider: LlmProviderConfig): LlmProviderConfig {
    const { apiKey: _apiKey, removeApiKey: _removeApiKey, ...rest } = provider;
    if (llmKeyIntent.hasDraft(provider)) return { ...rest, hasApiKey: true };
    if (provider.removeApiKey) return { ...rest, hasApiKey: false };
    return rest;
  },
};
