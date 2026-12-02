// What an installed agent needs set up before its tools can run (RFA-2):
// the `needs` gates of the registry tools its manifest lists, each with
// whether it is met right now. The card and the workspace header show it, so
// a user learns "needs a video provider" before asking for a video.

import type { AgentNeedStatus } from '../../../shared/types/agents';
import { needMet } from './tools/invoke-tool';
import type { RegisteredTool, ToolCapabilities } from './tools/registry-core';

/** One entry per distinct need, in the order the manifest first asks for it. */
export function agentNeedsFor(
  toolIds: string[],
  lookup: (id: string) => RegisteredTool | undefined,
  capabilities: ToolCapabilities,
): AgentNeedStatus[] {
  const needs: AgentNeedStatus[] = [];
  const seen = new Set<string>();
  for (const id of toolIds) {
    const need = lookup(id)?.needs;
    if (!need || seen.has(need)) continue;
    seen.add(need);
    needs.push({ need, met: needMet(need, capabilities) });
  }
  return needs;
}
