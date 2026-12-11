// What an agent can do and how far to trust it, both read off the manifest
// (agents plan §1.7). Pure functions: the dialogs and the card call them, and
// they are the only place either rule is written down.

import type {
  AgentManifest,
  AgentNeedStatus,
  AgentProviderNeed,
  InstalledAgent,
} from '@shared/types/agents';
import type { AgentCapability, TrustTag } from '../types';

const UNVERIFIED_NOTICE =
  'VidTSX has not reviewed this agent. It runs with your providers and credits.';

/**
 * ONE tag per card. `origin: 'builtin'` outranks the signature: built-ins ship
 * inside the signed installer and carry no `signature.json` of their own, so
 * they read as `unsigned` on disk (Stage 2 outcome) — and labelling a shipped
 * agent "Unverified. Use at your own risk" would be both alarming and wrong.
 */
export function trustTagFor(agent: InstalledAgent): TrustTag {
  if (agent.origin === 'builtin') {
    return { label: 'Built-in', tone: 'accent' };
  }
  switch (agent.signature) {
    case 'verified':
      return { label: 'Verified by VidTSX', tone: 'accent' };
    case 'signed-unknown':
      return {
        label: 'Signed, unverified publisher',
        tone: 'warning',
        notice: UNVERIFIED_NOTICE,
      };
    case 'unsigned':
    default:
      return {
        label: 'Unverified. Use at your own risk',
        tone: 'warning',
        notice: UNVERIFIED_NOTICE,
      };
  }
}

/**
 * Who published a copy, worded to follow "is" — for the import dialog's
 * publisher-change question. An unknown key is named by the keyId its package
 * chose, which is a label only: main compares the key itself.
 */
export function publisherLabel(agent: InstalledAgent): string {
  if (agent.origin === 'builtin') return 'built into VidTSX';
  switch (agent.signature) {
    case 'verified':
      return 'verified by VidTSX';
    case 'signed-unknown':
      return agent.keyId
        ? `signed by an unverified publisher (key "${agent.keyId}")`
        : 'signed by an unverified publisher';
    case 'unsigned':
    default:
      return 'unsigned';
  }
}

/** Plain-words capability lines — one per capability, nothing to configure. */
export function capabilitiesFor(manifest: AgentManifest): AgentCapability[] {
  const capabilities: AgentCapability[] = [];
  const tools = new Set(manifest.tools);
  const sdkTools = new Set(manifest.sdkTools ?? []);

  if (sdkTools.has('WebSearch') || sdkTools.has('WebFetch')) {
    capabilities.push({ id: 'web', label: 'Browses the web' });
  }
  if (tools.has('write_document')) {
    capabilities.push({ id: 'documents', label: 'Writes documents you can read and save' });
  }
  if (tools.has('generate_composition') || tools.has('edit_composition')) {
    capabilities.push({ id: 'compositions', label: 'Creates animated compositions' });
  }
  if (tools.has('generate_image')) {
    capabilities.push({ id: 'images', label: 'Generates images with your image provider' });
  }
  if (tools.has('generate_video')) {
    capabilities.push({ id: 'videos', label: 'Generates video with your video provider' });
  }
  if (tools.has('generate_audio')) {
    capabilities.push({ id: 'audio', label: 'Generates sound effects and music with your audio provider' });
  }
  if (tools.has('write_page')) {
    capabilities.push({ id: 'pages', label: 'Designs web pages you can preview and export' });
  }
  if (tools.has('render_composition')) {
    capabilities.push({ id: 'render', label: 'Renders videos through the render queue' });
  }
  if (tools.has('ask_user')) {
    capabilities.push({ id: 'ask', label: 'Asks you questions while it works' });
  }
  if (tools.has('get_brand')) {
    capabilities.push({ id: 'brand', label: 'Reads your brand (palette, fonts, vocabulary)' });
  }
  if (manifest.workspace?.sdkFileTools) {
    capabilities.push({ id: 'files', label: 'Writes files in its own session folder' });
  }
  if (manifest.memory?.propose) {
    capabilities.push({ id: 'memory', label: 'Proposes things to remember (you approve each)' });
  }
  return capabilities;
}

const NEED_LABELS: Record<AgentProviderNeed, string> = {
  'image-provider': 'image provider',
  'video-provider': 'video provider',
  'audio-provider': 'audio provider',
  'agent-provider': 'AI provider that can run tools',
};

/** "image provider", "video provider", … — the words the card and header use. */
export function needLabel(need: AgentProviderNeed): string {
  return NEED_LABELS[need];
}

const SHORT_LABELS: Record<AgentProviderNeed, string> = {
  'image-provider': 'image',
  'video-provider': 'video',
  'audio-provider': 'audio',
  'agent-provider': 'tool-capable AI',
};

/** The card's two short lines: what it needs, and what of that is missing. */
export function needsCardLines(needs: AgentNeedStatus[] | undefined): { needs: string; missing: string | null } | null {
  if (!needs || needs.length === 0) return null;
  const all = needs.map((n) => SHORT_LABELS[n.need]);
  const missing = needs.filter((n) => !n.met).map((n) => SHORT_LABELS[n.need]);
  return {
    needs: `Needs ${all.join(', ')} provider${all.length === 1 ? '' : 's'}`,
    missing: missing.length > 0 ? `Not set up: ${missing.join(', ')}` : null,
  };
}

/** The needs that are not set up yet, as one sentence; null when all are met. */
export function unmetNeedsSentence(needs: AgentNeedStatus[] | undefined): string | null {
  const unmet = (needs ?? [])
    .filter((n) => !n.met)
    .map((n) => needLabel(n.need))
    .map((label) => `${/^[aeiou]/i.test(label) ? 'an' : 'a'} ${label}`);
  if (unmet.length === 0) return null;
  const list = unmet.length === 1 ? unmet[0] : `${unmet.slice(0, -1).join(', ')} and ${unmet[unmet.length - 1]}`;
  return `Needs ${list}. Add ${unmet.length === 1 ? 'one' : 'them'} in AI → Providers.`;
}
