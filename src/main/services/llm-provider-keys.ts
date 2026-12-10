import type { ProviderConfig } from '../../engine/types';
import type { LlmProviderConfig } from '../../shared/ipc/types';

/**
 * LLM provider keys stay in the main process (CLAUDE.md; GPU e2e bug S1).
 * The renderer gets a has-key boolean, and sends a key only when the user
 * types a new one — an empty or missing key on save/test means "the one
 * main already stores for this provider id".
 */
export const llmProviderKeys = {
  /** The renderer's view of a provider: the key becomes `hasApiKey`. */
  redact(provider: LlmProviderConfig | ProviderConfig): LlmProviderConfig {
    const { apiKey, ...rest } = provider as LlmProviderConfig;
    return { ...rest, hasApiKey: Boolean(apiKey) };
  },

  /**
   * A renderer-sent provider as main stores/uses it: a typed key, else no key
   * when the renderer sent the remove intent (X1), else the stored key.
   */
  withStoredKey(provider: LlmProviderConfig, stored: ProviderConfig[]): ProviderConfig {
    const { apiKey, hasApiKey: _hasApiKey, removeApiKey, ...rest } = provider;
    if (apiKey && apiKey.trim()) return { ...rest, apiKey };
    if (removeApiKey) return rest;
    const key = stored.find((p) => p.id === provider.id)?.apiKey;
    return key ? { ...rest, apiKey: key } : rest;
  },
};
