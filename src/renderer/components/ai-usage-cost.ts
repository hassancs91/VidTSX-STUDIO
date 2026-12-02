// The Cost cell of AI › Usage's request table (RPS-2, 1.5 paid smoke). A
// subscription row still carries the notional API price the logger computed
// (RT-1), so it reads "on plan", not dollars; on-device work reads "free".

import { isPlanProvider } from '@shared/ai-usage/plan-providers';

/** Providers that run on this computer. */
const LOCAL_PROVIDERS = new Set(['local', 'local-whisper', 'local-llm']);

export function usageCostLabel(provider: string, costUsd: number): string {
  if (isPlanProvider(provider)) return 'on plan';
  if (LOCAL_PROVIDERS.has(provider) || provider.startsWith('local-')) return 'free';
  if (!(costUsd > 0)) return '—';
  if (costUsd < 0.01) return `$${costUsd.toFixed(4)}`;
  return `$${costUsd.toFixed(2)}`;
}
