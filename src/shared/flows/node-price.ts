// What ONE flow node will cost on this run, read off its config (R1, GPU e2e):
// the image step on its resolved provider + model × count, the video step at
// its model × seconds (× the audio rate when it makes sound). Pure — the Run
// form's "Priced steps" line and the agent's `run_flow` listing both use it.
// `null` = no config-based price (the caller falls back to the spec's hint).

import type { FlowNode } from '../types/flows';
import { getDefaultImageModelPriceUsd, getDefaultProviderModels } from '../presets/provider-model-defaults';
import { estimateVideoClipCost, formatUsd } from '../presets/video-model-prices';

/** What the renderer knows about the image providers when the node leaves them blank. */
export interface PriceContext {
  /** The active image provider (Images screen) — an image node with no provider runs there. */
  activeImageProvider?: string | null;
  /** Each image provider's default model — an image node with no model runs on it. */
  imageDefaultModels?: Readonly<Record<string, string>>;
}

export interface NodePrice {
  /** e.g. `fal nano-banana-pro, 1 image ≈ $0.15`. */
  hint: string;
  /** A dollar estimate when the catalog knows the rate. */
  usd?: number;
  /** The step runs on a free provider (local model, subscription CLI). */
  free?: boolean;
}

/** Image providers that never bill per image: the on-device engine and the subscription CLIs. */
const FREE_IMAGE_PROVIDERS = new Set(['local', 'gemini-cli', 'codex-cli']);
const MAX_IMAGE_COUNT = 4;

type VideoResolution = '' | '480p' | '720p' | '1080p' | '4k';

function text(value: unknown): string {
  return typeof value === 'string' ? value.trim() : '';
}

function num(value: unknown): number | undefined {
  const n = typeof value === 'number' ? value : typeof value === 'string' && value !== '' ? Number(value) : NaN;
  return Number.isFinite(n) ? n : undefined;
}

function imagePrice(config: Record<string, unknown>, ctx: PriceContext): NodePrice | null {
  const provider = text(config.providerId) || text(ctx.activeImageProvider);
  if (!provider) return null;
  if (FREE_IMAGE_PROVIDERS.has(provider)) return { hint: `free on ${provider}`, free: true };
  const model =
    text(config.model) ||
    text(ctx.imageDefaultModels?.[provider]) ||
    (getDefaultProviderModels(provider, 'image')[0]?.id ?? '');
  const count = Math.min(MAX_IMAGE_COUNT, Math.max(1, Math.round(num(config.count) ?? 1)));
  const images = `${count} image${count === 1 ? '' : 's'}`;
  const name = model ? `${provider} ${model}` : provider;
  const each = model ? getDefaultImageModelPriceUsd(provider, model) : 0;
  if (each <= 0) return { hint: `${name}, ${images}, price unknown` };
  const usd = each * count;
  return { hint: `${name}, ${images} ≈ $${formatUsd(usd)}`, usd };
}

function videoPrice(config: Record<string, unknown>): NodePrice | null {
  const model = text(config.model);
  if (!model) return null;
  const seconds = num(config.durationSeconds) ?? 5;
  const audio = config.generateAudio === 'on';
  const usd = estimateVideoClipCost(model, seconds, text(config.resolution) as VideoResolution, audio);
  const clip = `${model}, ${seconds} s${audio ? ' with audio' : ''}`;
  return usd !== undefined ? { hint: `${clip} ≈ $${formatUsd(usd)}`, usd } : { hint: `${clip}, rate unknown` };
}

/** The config-based price of one node, or `null` when its config doesn't settle one. */
export function nodePrice(node: Pick<FlowNode, 'toolId' | 'config'>, ctx: PriceContext = {}): NodePrice | null {
  const config = (node.config ?? {}) as Record<string, unknown>;
  if (node.toolId === 'generate_image') return imagePrice(config, ctx);
  if (node.toolId === 'generate_video') return videoPrice(config);
  return null;
}
