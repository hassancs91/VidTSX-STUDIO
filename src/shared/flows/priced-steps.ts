// The "Priced steps: …" line (flows plan §0.1 item 6): which nodes of a flow
// spend money, read off the registry's `NodeSpec.priced` / `priceHint`, in
// graph order. Pure — the run form renders it, and Stage 4's `run_flow`
// description lists the same steps.
//
// R1 (GPU e2e): a node whose config settles its price (the image step's
// provider + model × count, the video step's model × seconds) is named with
// THAT price, not the spec's catalog-wide hint; a step on a free provider
// (local, subscription CLI) drops out; the line ends with the total.

import type { FlowDoc, NodeSpec } from '../types/flows';
import { formatUsd } from '../presets/video-model-prices';
import { nodePrice, type PriceContext } from './node-price';

export interface PricedStep {
  nodeId: string;
  label: string;
  priceHint?: string;
  /** This step's dollar estimate, when its config and the catalog settle one. */
  usd?: number;
}

export type PricedSpecs = Readonly<Record<string, Pick<NodeSpec, 'label' | 'priced' | 'priceHint'>>>;

export function pricedSteps(doc: Pick<FlowDoc, 'graph'>, specs: PricedSpecs, ctx: PriceContext = {}): PricedStep[] {
  const steps: PricedStep[] = [];
  for (const node of doc.graph.nodes) {
    const spec = specs[node.toolId];
    if (!spec?.priced) continue;
    const price = nodePrice(node, ctx);
    if (price?.free) continue;
    const hint = price?.hint ?? spec.priceHint;
    steps.push({
      nodeId: node.id,
      label: spec.label,
      ...(hint ? { priceHint: hint } : {}),
      ...(price?.usd !== undefined ? { usd: price.usd } : {}),
    });
  }
  return steps;
}

function totalSuffix(steps: readonly PricedStep[]): string {
  const known = steps.filter((s) => s.usd !== undefined);
  if (known.length === 0) return '';
  const total = Math.round(known.reduce((sum, s) => sum + (s.usd ?? 0), 0) * 1000) / 1000;
  return known.length === steps.length
    ? ` — about $${formatUsd(total)} in all`
    : ` — at least $${formatUsd(total)}, plus the steps without a set price`;
}

/** `Priced steps: Generate Image (…), Generate Video ×2 (…) — about $0.50 in all` — or `''` for a free flow. */
export function pricedStepsLine(steps: readonly PricedStep[]): string {
  if (steps.length === 0) return '';
  // Repeats fold only when they cost the same (same label AND hint).
  const counts = new Map<string, { label: string; n: number; hint?: string }>();
  for (const step of steps) {
    const key = `${step.label}\u0000${step.priceHint ?? ''}`;
    const entry = counts.get(key) ?? { label: step.label, n: 0, ...(step.priceHint ? { hint: step.priceHint } : {}) };
    entry.n += 1;
    counts.set(key, entry);
  }
  const parts = [...counts.values()].map(({ label, n, hint }) => {
    const name = n > 1 ? `${label} ×${n}` : label;
    return hint ? `${name} (${hint})` : name;
  });
  return `Priced steps: ${parts.join(', ')}${totalSuffix(steps)}`;
}
