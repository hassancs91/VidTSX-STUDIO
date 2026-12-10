import { IpcMainInvokeEvent } from 'electron';
import { logEngine } from '../../logging/log-engine';
import { llmEngine, PROVIDER_PRESETS } from '../../engine';
import { llmLocalEngine } from '../../llm-engine';

const log = logEngine.createLogger('LLMHandlers');
import type { LlmToolPermission, LLMTurnUsage, ProviderConfig } from '../../engine/types';
import { getLlmProviders, saveLlmProviders, getProviderCredentials } from '../services/settings';
import { initLLMEngine } from '../services/llm-init';
import { llmProviderKeys } from '../services/llm-provider-keys';
import { extractHtmlCode } from '../../engine/utils';
import { aiUsageService } from '../services/ai-usage';
import type {
  LlmProvidersGetResponse,
  LlmProvidersSaveRequest,
  LlmProvidersSaveResponse,
  LlmProviderTestRequest,
  LlmProviderTestResponse,
  LlmGenerateRequest,
  LlmGenerateResponse,
  LlmChatGenerateRequest,
  LlmChatGenerateResponse,
  LlmCancelRequest,
  LlmCancelResponse,
} from '../../shared/ipc/types';
import { composeSystemPrompt } from '../services/skills-registry';
import { llmRequestScope } from './llm-request-scope';

// V1 ships only `agent-sdk` presets (V1_RELEASE_PLAN Phase H1) — every visible
// provider gets tools AND prompt caching; nothing ships degraded. The one-line
// H2 rule: filter PRESETS only, NEVER saved providers — a saved config for a
// hidden preset keeps working (grandfathered). The hidden set, the H4 override
// and the local-preset gate live in llm-preset-visibility.ts so the Model
// catalogs (provider-models.ts) apply the very same rule.
import { V1_HIDDEN_PRESET_IDS, allPresetsEnabled, localPresetAllowed } from '../services/llm-preset-visibility';

export async function handleLlmProvidersGet(): Promise<LlmProvidersGetResponse> {
  try {
    const { providers, activeProvider } = await getLlmProviders();

    // The Local provider only makes sense when node-llama-cpp is actually
    // loadable — production builds don't bundle it yet, so hide the preset
    // (and any stale saved config) there instead of offering a dead option.
    // This local case is the ONE exception to the filter-presets-only rule,
    // because a local config genuinely cannot run. It is also tied to the
    // LLMs tab flag (VITE_FF_AI_LLM): with the tab hidden nothing can manage
    // local models, so the preset — and the runtime probe — stay off.
    const localAvailable = localPresetAllowed() && (await llmLocalEngine.isAvailable());
    const credentials = await getProviderCredentials();
    const visibleProviders = (localAvailable ? providers : providers.filter((p) => p.type !== 'local'))
      // Shared-credential providers (presets with a `credentialId`) have no
      // enable toggle in the UI — the shared BYOK key IS the enablement
      // (Phase C rule), and a saved `enabled: false` is an artifact of the
      // wholesale provider save. Mirror what initLLMEngine registers so the
      // renderer (Inspector provider select) sees the truth.
      .map((p) => {
        const credentialId = PROVIDER_PRESETS.find((preset) => preset.id === p.id)?.credentialId;
        return credentialId && !p.apiKey && credentials[credentialId] ? { ...p, enabled: true } : p;
      });
    let visiblePresets = localAvailable
      ? PROVIDER_PRESETS
      : PROVIDER_PRESETS.filter((p) => p.type !== 'local');
    if (!allPresetsEnabled()) {
      visiblePresets = visiblePresets.filter((p) => !V1_HIDDEN_PRESET_IDS.has(p.id));
    }

    // Surface auto-enabled presets that need no saved config: local models
    // (keyless) and BYOK providers whose shared credential exists. Never send
    // the credential itself to the renderer.
    const savedIds = new Set(providers.map((p) => p.id));
    const extras: ProviderConfig[] = [];
    // A fresh profile has nothing saved, and initLLMEngine then registers the
    // keyless Claude subscription by default (buildDefaultConfigs); AI >
    // Providers draws its switch ON with nothing to save. Report the same
    // truth here, or every picker reads "No providers configured" until the
    // user toggles that switch and saves (RSH-2). Only when NOTHING is saved:
    // beside other saved configs the engine registers no such default.
    const subscriptionPreset = visiblePresets.find((p) => p.id === 'claude-subscription');
    if (providers.length === 0 && subscriptionPreset) {
      extras.push({ ...subscriptionPreset, enabled: true });
    }
    const localPreset = visiblePresets.find((p) => p.id === 'local');
    if (localPreset && !savedIds.has('local')) {
      extras.push({ ...localPreset, enabled: true });
    }
    for (const preset of PROVIDER_PRESETS) {
      if (!preset.credentialId || savedIds.has(preset.id)) continue;
      if (credentials[preset.credentialId]) extras.push({ ...preset, enabled: true });
    }

    // H2 stranding guard: an active pointer at a preset this handler filtered
    // (stale `local`, or a hidden preset with no saved config) would render a
    // blank select while main kept using it. Fall back to the first usable
    // returned provider — renderer display only; main's resolveToolSupport
    // reads settings unfiltered and stays the truth.
    const returned = [...visibleProviders, ...extras];
    const resolvedActive = activeProvider || llmEngine.getActiveProvider();
    const filteredIds = new Set(
      PROVIDER_PRESETS.filter((p) => !visiblePresets.some((v) => v.id === p.id)).map((p) => p.id),
    );
    const activeOut =
      resolvedActive && filteredIds.has(resolvedActive) && !returned.some((p) => p.id === resolvedActive)
        ? (returned.find((p) => p.enabled)?.id ?? null)
        : resolvedActive;

    return {
      // S1: keys stay in main — the renderer sees `hasApiKey` only.
      providers: returned.map(llmProviderKeys.redact),
      activeProvider: activeOut,
      presets: visiblePresets,
    };
  } catch (err) {
    return {
      providers: [],
      activeProvider: null,
      presets: PROVIDER_PRESETS.filter((p) => !V1_HIDDEN_PRESET_IDS.has(p.id)),
    };
  }
}

export async function handleLlmProvidersSave(
  _event: IpcMainInvokeEvent,
  data: LlmProvidersSaveRequest
): Promise<LlmProvidersSaveResponse> {
  try {
    // The renderer never holds a saved key (S1): a provider sent without one
    // keeps the key main stores for that id; a typed key replaces it.
    const { providers: stored } = await getLlmProviders();
    const toSave = data.providers.map((p) => llmProviderKeys.withStoredKey(p, stored));
    await saveLlmProviders(toSave, data.activeProvider);

    // Re-materialize the engine from the just-saved settings via the same
    // path boot uses. Registering `data.providers` raw here used to drop the
    // BYOK credential merge and the keyless presets (local, credential-backed
    // openrouter/zai) until the next app restart.
    const currentProviders = llmEngine.getProviders();
    for (const id of currentProviders) {
      llmEngine.unregister(id);
    }
    await initLLMEngine();

    return { success: true };
  } catch (err) {
    const error = err instanceof Error ? err.message : 'Failed to save provider settings';
    return { success: false, error };
  }
}

export async function handleLlmProviderTest(
  _event: IpcMainInvokeEvent,
  data: LlmProviderTestRequest
): Promise<LlmProviderTestResponse> {
  try {
    const { providers: stored } = await getLlmProviders();
    const config: ProviderConfig = { ...llmProviderKeys.withStoredKey(data.provider, stored), enabled: true };
    const testId = `__test_${config.id}_${Date.now()}`;
    const testConfig: ProviderConfig = { ...config, id: testId };

    log.debug('Testing provider', { id: testConfig.id, type: testConfig.type, defaultModel: testConfig.defaultModel });

    llmEngine.register(testConfig);

    try {
      log.debug('Calling generateWith for test...');
      const result = await llmEngine.generateWith(testId, {
        prompt: 'Say hello in one word.',
        maxTokens: 32,
      });

      log.debug('Test success', { response: result.text.trim() });

      // Log usage (fire-and-forget)
      aiUsageService.appendEntry({
        timestamp: new Date().toISOString(),
        provider: config.id,
        model: result.model || config.defaultModel,
        featureSource: 'provider-test',
        inputTokens: result.usage?.inputTokens ?? 0,
        outputTokens: result.usage?.outputTokens ?? 0,
        cacheReadInputTokens: result.usage?.cacheReadInputTokens ?? 0,
        costUsd: result.usage?.costUsd ?? 0,
        durationMs: result.durationMs ?? 0,
        requestType: 'llm',
      }).catch(() => {});

      return {
        success: true,
        responseText: result.text.trim(),
        durationMs: result.durationMs,
      };
    } finally {
      llmEngine.unregister(testId);
    }
  } catch (err) {
    log.error('Provider test failed', err);
    const error = err instanceof Error ? err.message : 'Connection test failed';
    return { success: false, error };
  }
}

/**
 * Runs an LLM generation directly (no IPC round-trip). Used by the IPC handler
 * below and by main-process callers like the TSX job engine, which also pass a
 * per-job AbortSignal — something the IPC request cannot carry.
 */
export async function runLlmGenerate(
  data: LlmGenerateRequest,
  signal?: AbortSignal,
  onTextDelta?: (delta: string) => void,
  /** In-process-only request fields the IPC type can't carry (live objects)
   *  or that must never come from the renderer (trailing prompt text). */
  extras?: {
    mcpServers?: Record<string, unknown>;
    trailingSystemPrompt?: string;
    /** Between the skills and the trailing block (the Studio editing preset). */
    middleSystemPrompt?: string;
    /** Agent SDK cwd + permission hook — the agents feature's file-tool guard. */
    cwd?: string;
    canUseTool?: LlmToolPermission;
    /** Per-API-response usage as it happens (Agent SDK providers) — the TSX builder's token cap. */
    onTurn?: (turn: LLMTurnUsage) => void;
    /**
     * Which installed agent this request is for, stamped on the usage row
     * (agents plan §9). It lives in `extras` rather than on the request
     * because it must never come from the renderer: a usage row that can be
     * attributed by whoever asks is not accounting.
     */
    agentId?: string;
  }
): Promise<LlmGenerateResponse> {
  try {
    const start = Date.now();

    const composedSystemPrompt =
      (data.skillIds && data.skillIds.length > 0) ||
      extras?.trailingSystemPrompt ||
      extras?.middleSystemPrompt
        ? await composeSystemPrompt(
            data.systemPrompt ?? '',
            data.skillIds ?? [],
            extras?.trailingSystemPrompt,
            extras?.middleSystemPrompt,
          )
        : data.systemPrompt;

    // Content policy clause for Flows (CONTENT_SAFETY_DESIGN.md D4): a flow's
    // system prompt is user-authored config, so the app's one policy line is
    // appended main-side. Text only — LLM surfaces carry NO moderation hooks,
    // by design (the visual gates sit on the image/video engines).
    const finalSystemPrompt =
      data.featureSource === 'flows'
        ? `${composedSystemPrompt ?? ''}${composedSystemPrompt ? '\n\n' : ''}Content policy: this app does not produce sexual or explicit content. Decline such requests and state why.`
        : composedSystemPrompt;

    const request = {
      prompt: data.prompt,
      systemPrompt: finalSystemPrompt,
      ...(data.model ? { model: data.model } : {}),
      ...(data.maxTokens ? { maxTokens: data.maxTokens } : {}),
      ...(data.temperature !== undefined ? { temperature: data.temperature } : {}),
      ...(data.thinking ? { thinking: data.thinking } : {}),
      ...(data.effort ? { effort: data.effort } : {}),
      ...(data.maxTurns ? { maxTurns: data.maxTurns } : {}),
      ...(data.reflectionLoops ? { reflectionLoops: data.reflectionLoops } : {}),
      ...(data.reflectionPrompt ? { reflectionPrompt: data.reflectionPrompt } : {}),
      ...(data.images ? { images: data.images } : {}),
      ...(data.agentTools ? { agentTools: data.agentTools } : {}),
      ...(data.allowedTools ? { allowedTools: data.allowedTools } : {}),
      ...(data.sessionScope ? { sessionScope: data.sessionScope } : {}),
      ...(data.messages ? { messages: data.messages } : {}),
      ...(signal ? { signal } : {}),
      ...(onTextDelta ? { onTextDelta } : {}),
      ...(extras?.onTurn ? { onTurn: extras.onTurn } : {}),
      ...(extras?.mcpServers ? { mcpServers: extras.mcpServers } : {}),
      ...(extras?.cwd ? { cwd: extras.cwd } : {}),
      ...(extras?.canUseTool ? { canUseTool: extras.canUseTool } : {}),
    };

    const result = data.providerId
      ? await llmEngine.generateWith(data.providerId, request)
      : await llmEngine.generate(request);

    const durationMs = Date.now() - start;

    // Log usage (fire-and-forget)
    aiUsageService.appendEntry({
      timestamp: new Date().toISOString(),
      provider: result.provider || data.providerId || 'unknown',
      model: result.model || data.model || 'unknown',
      featureSource: data.featureSource ?? 'other',
      inputTokens: result.usage?.inputTokens ?? 0,
      outputTokens: result.usage?.outputTokens ?? 0,
      cacheReadInputTokens: result.usage?.cacheReadInputTokens ?? 0,
      costUsd: result.usage?.costUsd ?? 0,
      durationMs,
      requestType: 'llm',
      ...(extras?.agentId ? { agentId: extras.agentId } : {}),
    }).catch(() => {});

    return {
      success: true,
      text: result.text,
      thinking: result.thinking,
      model: result.model,
      durationMs,
      debugLog: result.debugLog,
      usage: result.usage,
    };
  } catch (err) {
    const error = err instanceof Error ? err.message : 'Generation failed';
    return { success: false, error };
  }
}

/** The registry tag for a renderer request: its window + what it said it was. */
function requestTag(event: IpcMainInvokeEvent, data: { featureSource?: string; sessionScope?: string }) {
  return {
    ...(event.sender ? { senderId: event.sender.id } : {}),
    ...(data.featureSource ? { featureSource: data.featureSource } : {}),
    ...(data.sessionScope ? { sessionScope: data.sessionScope } : {}),
  };
}

export async function handleLlmGenerate(
  event: IpcMainInvokeEvent,
  data: LlmGenerateRequest
): Promise<LlmGenerateResponse> {
  // Scoped cancellation (llm-request-scope.ts): the request gets its own
  // signal so LLM_CANCEL from this window reaches it and nothing else.
  const scope = llmRequestScope.begin(requestTag(event, data));
  try {
    return await runLlmGenerate(data, scope.signal);
  } finally {
    scope.end();
  }
}

export async function handleLlmChatGenerate(
  event: IpcMainInvokeEvent,
  data: LlmChatGenerateRequest
): Promise<LlmChatGenerateResponse> {
  const scope = llmRequestScope.begin(requestTag(event, data));
  try {
    const request = {
      signal: scope.signal,
      prompt: data.messages[data.messages.length - 1]?.content || '',
      messages: data.messages,
      systemPrompt: data.systemPrompt,
      ...(data.model ? { model: data.model } : {}),
      ...(data.maxTokens ? { maxTokens: data.maxTokens } : {}),
      ...(data.temperature !== undefined ? { temperature: data.temperature } : {}),
      ...(data.thinking ? { thinking: data.thinking } : {}),
      ...(data.effort ? { effort: data.effort } : {}),
      ...(data.maxTurns ? { maxTurns: data.maxTurns } : {}),
      ...(data.sessionScope ? { sessionScope: data.sessionScope } : {}),
    };

    const result = data.providerId
      ? await llmEngine.generateWith(data.providerId, request)
      : await llmEngine.generate(request);

    // Log usage (fire-and-forget)
    aiUsageService.appendEntry({
      timestamp: new Date().toISOString(),
      provider: result.provider || data.providerId || 'unknown',
      model: result.model || data.model || 'unknown',
      featureSource: data.featureSource ?? 'ai-chat',
      inputTokens: result.usage?.inputTokens ?? 0,
      outputTokens: result.usage?.outputTokens ?? 0,
      cacheReadInputTokens: result.usage?.cacheReadInputTokens ?? 0,
      costUsd: result.usage?.costUsd ?? 0,
      durationMs: result.durationMs ?? 0,
      requestType: 'llm',
    }).catch(() => {});

    return {
      success: true,
      text: result.text,
      thinking: result.thinking,
      htmlCode: extractHtmlCode(result.text),
      model: result.model,
      durationMs: result.durationMs,
      debugLog: result.debugLog,
      usage: result.usage,
    };
  } catch (err) {
    const error = err instanceof Error ? err.message : 'Chat generation failed';
    return { success: false, error };
  } finally {
    scope.end();
  }
}

/**
 * Cancel the calling window's in-flight renderer requests — optionally only
 * those with the given feature source / session scope. This used to be
 * `llmEngine.abortActive()`, which the Claude provider answers by closing
 * EVERY session it holds: a Stop in the Tools chat killed a running Studio
 * turn on the same provider (V1 completion plan, W3 finding 2). Main-process
 * callers own their signals and are out of reach here by construction.
 */
export async function handleLlmCancel(
  event: IpcMainInvokeEvent,
  data?: LlmCancelRequest
): Promise<LlmCancelResponse> {
  try {
    const cancelled = llmRequestScope.cancel(requestTag(event, data ?? {}));
    log.debug('LLM cancel', { cancelled, featureSource: data?.featureSource, sessionScope: data?.sessionScope });
    return { success: true, cancelled };
  } catch {
    return { success: false };
  }
}
