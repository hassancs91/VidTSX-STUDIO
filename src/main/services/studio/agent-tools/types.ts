// Shared contract for the Studio agent's tool groups (V1 completion plan
// §2.3). Every group file exports one `build*Tools(ctx)` that returns the
// typed SDK tool definitions for its group; `index.ts` assembles the server.
// The per-turn state lives on the context so groups can share the
// "one proposal per turn" discipline without a module singleton.

import type { createSdkMcpServer } from '@anthropic-ai/claude-agent-sdk';
import type {
  StudioAgentAssetInfo,
  StudioAgentEvent,
  StudioAgentSendRequest,
} from '../../../../shared/ipc/types/studio';
import type { StudioMediaAsset, StudioShot } from '../../../../shared/types/studio';
import { loadProject } from '../project-store';

/** One SDK tool as `createSdkMcpServer` accepts it. */
export type StudioTool = NonNullable<Parameters<typeof createSdkMcpServer>[0]['tools']>[number];

/**
 * Mutable per-turn state shared by every tool of one run. One proposal per
 * turn (cuts OR shots OR an insert — kind-agnostic, matching the renderer's
 * one-open-review rule); one memory/promotion card per turn.
 */
export interface StudioTurnState {
  /** Id of the review-panel proposal created this turn, if any. */
  proposalId: string | null;
  /** Shots generated this pass, by id — overlays the request's pool snapshot. */
  generatedShots: Map<string, StudioShot>;
  /** Project assets imported on use this turn (generate_video, insert_asset
   *  with a library ref) — the renderer merged them from 'assets-imported'. */
  importedAssets: Map<string, StudioMediaAsset>;
  memoryProposalCreated: boolean;
  stylePromotionCreated: boolean;
  /** W4: one vocabulary card per turn (its own gate — it does not block
   *  the review proposals or the memory cards). */
  vocabularyProposalCreated: boolean;
  /** W5: one preset-update card per turn (its own gate, like vocabulary). */
  presetProposalCreated: boolean;
  /** B7 step 4b: per asset, its source ranges on the timeline after an apply
   *  this turn (the renderer's answer) — overlays the inventory's turn-start
   *  `sourceKeeps`. Created on first use. */
  sourceKeeps?: Map<string, Array<{ start: number; end: number }>>;
  /** Shots edited this turn (edit_tsx_shot) and the version each is on now,
   *  over the editor's turn-start snapshot. Created on first use. */
  editedShotVersions?: Map<string, number>;
}

export function createTurnState(): StudioTurnState {
  return {
    proposalId: null,
    generatedShots: new Map(),
    importedAssets: new Map(),
    memoryProposalCreated: false,
    stylePromotionCreated: false,
    vocabularyProposalCreated: false,
    presetProposalCreated: false,
  };
}

export interface StudioToolContext {
  req: StudioAgentSendRequest;
  signal: AbortSignal;
  /** Resolved provider id (undefined = the app default). */
  providerId?: string;
  emit: (event: StudioAgentEvent) => void;
  state: StudioTurnState;
}

/** A tool result: plain text, optionally flagged as an error for the model. */
export function text(content: string, isError = false) {
  return { content: [{ type: 'text' as const, text: content }], ...(isError ? { isError: true } : {}) };
}

/** Emit a tool-activity chip for the chat panel. */
export function emitTool(ctx: StudioToolContext, tool: string, detail?: string): void {
  ctx.emit({
    projectId: ctx.req.projectId,
    kind: 'tool',
    tool,
    ...(detail ? { detail } : {}),
  });
}

/** Update the latest tool chip in place (long-running tools). */
export function emitProgress(
  ctx: StudioToolContext,
  tool: string,
  message: string,
  percent?: number,
): void {
  ctx.emit({
    projectId: ctx.req.projectId,
    kind: 'progress',
    tool,
    message,
    ...(percent !== undefined ? { percent } : {}),
  });
}

/** True while a review-panel proposal is open (renderer's, or this turn's). */
export function reviewBlocked(ctx: StudioToolContext): boolean {
  return ctx.req.reviewOpen || ctx.state.proposalId !== null;
}

/** The project's active brand id, or undefined when it has none (or the
 *  project could not be loaded — a missing brand must never fail a tool). */
export async function readProjectBrandId(projectId: string): Promise<string | undefined> {
  try {
    return (await loadProject(projectId)).settings.brandId;
  } catch {
    return undefined;
  }
}

export function errorText(err: unknown): string {
  return err instanceof Error ? err.message : String(err);
}

/** B7 step 4b: keep the renderer's post-apply source ranges for this turn. */
export function noteAppliedKeeps(
  state: StudioTurnState,
  sourceKeeps: Record<string, Array<{ start: number; end: number }>> | undefined,
): void {
  if (!sourceKeeps) return;
  state.sourceKeeps ??= new Map();
  for (const [assetId, keeps] of Object.entries(sourceKeeps)) state.sourceKeeps.set(assetId, keeps);
}

/** The asset with this turn's latest source ranges (none left = absent, the
 *  inventory's rule for an asset that is not on the timeline). */
function withTurnKeeps(ctx: StudioToolContext, asset: StudioAgentAssetInfo): StudioAgentAssetInfo {
  const keeps = ctx.state.sourceKeeps?.get(asset.id);
  if (!keeps) return asset;
  const next: StudioAgentAssetInfo = { ...asset };
  delete next.sourceKeeps;
  if (keeps.length > 0) next.sourceKeeps = keeps;
  return next;
}

/** A project asset as the tools see it: the turn-start inventory plus
 *  anything imported on use this turn, with the timeline's source ranges as
 *  the last apply of this turn left them. */
export function findProjectAsset(
  ctx: StudioToolContext,
  assetId: string,
): StudioAgentAssetInfo | undefined {
  const known = ctx.req.assets.find((a) => a.id === assetId);
  if (known) return withTurnKeeps(ctx, known);
  const imported = ctx.state.importedAssets.get(assetId);
  return imported ? withTurnKeeps(ctx, assetInfoFromMedia(imported)) : undefined;
}

export function assetInfoFromMedia(asset: StudioMediaAsset): StudioAgentAssetInfo {
  return {
    id: asset.id,
    name: asset.path.split(/[\\/]/).pop() ?? asset.id,
    kind: asset.kind,
    path: asset.path,
    ...(asset.description ? { description: asset.description } : {}),
    durationSeconds: asset.probe.duration,
  };
}

/** Every project asset the agent may name right now. */
export function projectInventory(ctx: StudioToolContext): StudioAgentAssetInfo[] {
  return [
    ...ctx.req.assets,
    ...[...ctx.state.importedAssets.values()].map(assetInfoFromMedia),
  ].map((asset) => withTurnKeeps(ctx, asset));
}
