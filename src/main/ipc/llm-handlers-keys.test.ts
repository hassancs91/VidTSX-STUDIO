// S1 (GPU e2e bug-fix run): provider API keys never reach the renderer.
// llmProvidersGet answers with has-key booleans only; save and test take the
// key from main's store when the renderer sends none (it never has one).
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { ProviderConfig } from '../../engine/types';

const FAKE_KEY = 'fake-test-key-not-real-0001';
const NEW_KEY = 'fake-test-key-not-real-0002';

const state = vi.hoisted(() => ({
  providers: [] as unknown[],
  activeProvider: 'claude-api' as string | null,
  credentials: {} as Record<string, string>,
  saved: null as { providers: unknown[]; activeProvider: string } | null,
  registered: [] as unknown[],
}));

vi.mock('electron', () => ({
  app: { getPath: () => 'C:/tmp', isPackaged: false, getAppPath: () => 'C:/tmp' },
}));
vi.mock('../../llm-engine', () => ({
  llmLocalEngine: { isAvailable: async () => false },
}));
vi.mock('../../engine', async () => {
  const { PROVIDER_PRESETS } = await vi.importActual<typeof import('../../engine/presets')>(
    '../../engine/presets',
  );
  return {
    PROVIDER_PRESETS,
    llmEngine: {
      getActiveProvider: () => null,
      getProviders: () => [],
      register: (config: unknown) => {
        state.registered.push(config);
      },
      unregister: () => {},
      generateWith: async () => ({ text: 'hello', model: 'm', durationMs: 1 }),
    },
  };
});
vi.mock('../services/settings', () => ({
  getLlmProviders: async () => ({
    providers: state.providers,
    activeProvider: state.activeProvider,
  }),
  saveLlmProviders: async (providers: unknown[], activeProvider: string) => {
    state.saved = { providers, activeProvider };
  },
  getProviderCredentials: async () => state.credentials,
}));
vi.mock('../services/llm-init', () => ({
  initLLMEngine: async () => {},
}));
vi.mock('../services/ai-usage', () => ({
  aiUsageService: { appendEntry: async () => {} },
}));

import { handleLlmProvidersGet, handleLlmProvidersSave, handleLlmProviderTest } from './llm-handlers';

const claudeApi: ProviderConfig = {
  id: 'claude-api',
  name: 'Claude (API Key)',
  type: 'agent-sdk',
  authMode: 'api-key',
  apiKey: FAKE_KEY,
  defaultModel: 'claude-sonnet',
  enabled: true,
};
const customNoKey: ProviderConfig = {
  id: 'custom-1',
  name: 'Custom',
  type: 'openai-compat',
  authMode: 'api-key',
  baseURL: 'http://localhost:1234/v1',
  defaultModel: 'x',
  enabled: true,
};

const event = {} as Parameters<typeof handleLlmProvidersSave>[0];

afterEach(() => {
  state.providers = [];
  state.activeProvider = 'claude-api';
  state.credentials = {};
  state.saved = null;
  state.registered = [];
});

describe('S1 — llmProvidersGet carries no API key', () => {
  it('replaces every saved key with a has-key boolean', async () => {
    state.providers = [claudeApi, customNoKey];
    const res = await handleLlmProvidersGet();

    expect(JSON.stringify(res)).not.toContain(FAKE_KEY);
    for (const p of res.providers) expect(p).not.toHaveProperty('apiKey');
    expect(res.providers.find((p) => p.id === 'claude-api')?.hasApiKey).toBe(true);
    expect(res.providers.find((p) => p.id === 'custom-1')?.hasApiKey).toBe(false);
  });

  it('never leaks a shared credential either', async () => {
    state.credentials = { openrouter: FAKE_KEY };
    const res = await handleLlmProvidersGet();
    expect(JSON.stringify(res)).not.toContain(FAKE_KEY);
  });
});

describe('S1 — save and test use main\'s stored key', () => {
  it('a save without a key keeps the stored key, and stores no hasApiKey flag', async () => {
    state.providers = [claudeApi];
    const { providers } = await handleLlmProvidersGet();
    const result = await handleLlmProvidersSave(event, { providers, activeProvider: 'claude-api' });

    expect(result.success).toBe(true);
    const saved = state.saved?.providers as ProviderConfig[];
    expect(saved.find((p) => p.id === 'claude-api')?.apiKey).toBe(FAKE_KEY);
    for (const p of saved) expect(p).not.toHaveProperty('hasApiKey');
    expect(saved.find((p) => p.id === 'custom-1')).toBeUndefined();
  });

  it('a newly typed key replaces the stored one', async () => {
    state.providers = [claudeApi];
    const { providers } = await handleLlmProvidersGet();
    const edited = providers.map((p) => (p.id === 'claude-api' ? { ...p, apiKey: NEW_KEY } : p));
    await handleLlmProvidersSave(event, { providers: edited, activeProvider: 'claude-api' });

    const saved = state.saved?.providers as ProviderConfig[];
    expect(saved.find((p) => p.id === 'claude-api')?.apiKey).toBe(NEW_KEY);
  });

  it('X1 — an explicit remove intent deletes the stored key, and nothing echoes a key', async () => {
    state.providers = [claudeApi];
    const { providers } = await handleLlmProvidersGet();
    const edited = providers.map((p) => (p.id === 'claude-api' ? { ...p, removeApiKey: true } : p));
    const result = await handleLlmProvidersSave(event, { providers: edited, activeProvider: 'claude-api' });

    expect(result.success).toBe(true);
    expect(JSON.stringify(result)).not.toContain(FAKE_KEY);
    const saved = state.saved?.providers as ProviderConfig[];
    const claude = saved.find((p) => p.id === 'claude-api');
    expect(claude).toBeDefined();
    expect(claude).not.toHaveProperty('apiKey');
    expect(claude).not.toHaveProperty('removeApiKey');
    expect(JSON.stringify(saved)).not.toContain(FAKE_KEY);

    // The next read reports no key (and still carries none).
    state.providers = saved;
    const after = await handleLlmProvidersGet();
    expect(after.providers.find((p) => p.id === 'claude-api')?.hasApiKey).toBe(false);
    expect(JSON.stringify(after)).not.toContain(FAKE_KEY);
  });

  it('X1 — a typed key wins over a stale remove intent', async () => {
    state.providers = [claudeApi];
    const { providers } = await handleLlmProvidersGet();
    const edited = providers.map((p) =>
      p.id === 'claude-api' ? { ...p, removeApiKey: true, apiKey: NEW_KEY } : p,
    );
    await handleLlmProvidersSave(event, { providers: edited, activeProvider: 'claude-api' });

    const saved = state.saved?.providers as ProviderConfig[];
    expect(saved.find((p) => p.id === 'claude-api')?.apiKey).toBe(NEW_KEY);
    for (const p of saved) expect(p).not.toHaveProperty('removeApiKey');
  });

  it('X1 — a connection test with a remove intent does not use the stored key', async () => {
    state.providers = [claudeApi];
    const { providers } = await handleLlmProvidersGet();
    const provider = providers.find((p) => p.id === 'claude-api');
    if (!provider) throw new Error('claude-api missing');
    await handleLlmProviderTest(event, { provider: { ...provider, removeApiKey: true } });

    const registered = state.registered[0] as ProviderConfig | undefined;
    expect(registered?.apiKey).toBeUndefined();
  });

  it('a connection test without a key runs with the stored key', async () => {
    state.providers = [claudeApi];
    const { providers } = await handleLlmProvidersGet();
    const provider = providers.find((p) => p.id === 'claude-api');
    if (!provider) throw new Error('claude-api missing');
    const result = await handleLlmProviderTest(event, { provider });

    expect(result.success).toBe(true);
    const registered = state.registered[0] as ProviderConfig;
    expect(registered.apiKey).toBe(FAKE_KEY);
    expect(registered).not.toHaveProperty('hasApiKey');
  });
});
