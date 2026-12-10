// The line under the Generate button (RPS-1, 1.5 paid smoke): what this run
// will cost, read off the same catalog rates the usage log uses — so the
// Images screen states a price before the click, as Videos and the Creator do.

import { getDefaultImageModelPriceUsd } from '@shared/presets/provider-model-defaults';
import { formatUsd } from '@shared/presets/video-model-prices';

/** Subscription CLIs: billed to the user's own plan, never per image. */
const PLAN_PROVIDERS = new Set(['gemini-cli', 'codex-cli']);

export function imageCostHint(
  providerId: string | null | undefined,
  modelId: string,
  numImages: number,
): string {
  if (providerId === 'local') return 'Ctrl+Enter · free, runs on this computer';
  if (providerId && PLAN_PROVIDERS.has(providerId)) return 'Ctrl+Enter · on your plan';
  const each = providerId && modelId ? getDefaultImageModelPriceUsd(providerId, modelId) : 0;
  if (each <= 0) return 'Ctrl+Enter to generate';
  const count = Math.max(1, numImages);
  return `Ctrl+Enter · ~$${formatUsd(each * count)} estimated`;
}
