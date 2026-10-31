// Agents IPC contracts (agents plan §3). The renderer never sees a filesystem
// path it could act on: it sends ids and receives records, and every path in a
// payload is relative to a root main owns.

import type { StudioMemory } from '../../types/studio-memory';
import type {
  AgentArtifact,
  AgentChatMessage,
  AgentJobStatus,
  AgentMemoryProposal,
  AgentMemoryScope,
  AgentSession,
  AgentSessionSummary,
  InstalledAgent,
  InteractionReply,
  StarterAnswers,
} from '../../types/agents';

// ─── Installed agents ───

export interface AgentsListResponse {
  success: boolean;
  agents?: InstalledAgent[];
  error?: string;
}

export interface AgentsInspectRequest {
  /**
   * An installed agent id, or a package file to read without installing.
   * NEITHER means "let the user find one": main opens the OS picker, so the
   * renderer never handles a path it did not already have.
   */
  agentId?: string;
  filePath?: string;
}

export interface AgentsInspectResponse {
  success: boolean;
  agent?: InstalledAgent;
  /** The package that was read, when main picked it. */
  filePath?: string;
  /** The picker was dismissed — not an error. */
  canceled?: boolean;
  /** Per-buyer stamp the store added; never signed, shown for information. */
  licensee?: { name: string; orderId?: string; issuedAt?: string };
  error?: string;
}

/** A double-clicked `.vidtsxagent` (§1.6). The PATH parks in main until the
 *  Agents screen claims it, so this event's only job is to get the user there;
 *  the path rides along when it is known and is absent on a cold start, where
 *  the gallery claims it on mount anyway. */
export interface AgentsPackageOpenFileEvent {
  filePath?: string;
}

export interface AgentsPendingPackageResponse {
  /** The parked path, cleared by this read. Absent when there is none. */
  filePath?: string;
}

export interface AgentsInstallRequest {
  filePath: string;
  /** Set after the user confirmed a downgrade. */
  confirmDowngrade?: boolean;
  /** Set after the user confirmed installing over a different publisher's copy. */
  confirmPublisherChange?: boolean;
}

export interface AgentsInstallResponse {
  success: boolean;
  agent?: InstalledAgent;
  /** The install stopped and wants an explicit yes first — a publisher change
   *  is asked before a downgrade. */
  needsConfirm?: 'downgrade' | 'publisher';
  /** Version already installed, when `needsConfirm` is `downgrade`. */
  installedVersion?: string;
  /** The copy that would be replaced, when `needsConfirm` is `publisher`. */
  installed?: InstalledAgent;
  error?: string;
}

export interface AgentsRemoveRequest {
  agentId: string;
}

export interface AgentsRemoveResponse {
  success: boolean;
  /** A built-in that reappeared once the user copy was removed. */
  restoredBuiltin?: InstalledAgent;
  error?: string;
}

export interface AgentsCheckUpdateRequest {
  agentId: string;
}

export interface AgentsCheckUpdateResponse {
  success: boolean;
  agent?: InstalledAgent;
  error?: string;
}

// ─── Sessions ───

export interface AgentSessionsListRequest {
  agentId: string;
}

export interface AgentSessionsListResponse {
  success: boolean;
  sessions?: AgentSessionSummary[];
  error?: string;
}

export interface AgentSessionCreateRequest {
  agentId: string;
  title?: string;
  providerId?: string;
  model?: string;
  starter?: StarterAnswers;
  /** W4: the brand the session generates under. Absent = the library
   *  default (the pre-W4 behaviour); null = no brand; a string = that one. */
  brandId?: string | null;
}

export interface AgentSessionCreateResponse {
  success: boolean;
  session?: AgentSession;
  error?: string;
}

export interface AgentSessionLoadRequest {
  agentId: string;
  sessionId: string;
}

export interface AgentSessionLoadResponse {
  success: boolean;
  session?: AgentSession;
  messages?: AgentChatMessage[];
  artifacts?: AgentArtifact[];
  error?: string;
}

export interface AgentSessionDeleteRequest {
  agentId: string;
  sessionId: string;
}

export interface AgentSessionDeleteResponse {
  success: boolean;
  error?: string;
}

export interface AgentSessionRenameRequest {
  agentId: string;
  sessionId: string;
  title: string;
}

export interface AgentSessionRenameResponse {
  success: boolean;
  session?: AgentSession;
  error?: string;
}

/** agents:session:brand:set — change the brand an open session generates
 *  under (W4). Applies from the next turn; media already filed keeps the
 *  tag it was filed with. null clears it. */
export interface AgentSessionBrandSetRequest {
  agentId: string;
  sessionId: string;
  brandId: string | null;
}

export interface AgentSessionBrandSetResponse {
  success: boolean;
  session?: AgentSession;
  error?: string;
}

// ─── Runs ───

export interface AgentRunSendRequest {
  agentId: string;
  sessionId: string;
  prompt: string;
  providerId?: string;
  model?: string;
}

export interface AgentRunSendResponse {
  success: boolean;
  text?: string;
  /** False on a provider that cannot run tools — the degraded mode (§1.8). */
  toolsAvailable?: boolean;
  error?: string;
}

export interface AgentRunCancelRequest {
  agentId: string;
  sessionId: string;
}

export interface AgentRunCancelResponse {
  success: boolean;
}

export interface AgentInteractionReplyRequest {
  agentId: string;
  sessionId: string;
  reply: InteractionReply;
}

export interface AgentInteractionReplyResponse {
  success: boolean;
  error?: string;
}

// ─── Artifact handoffs (§1.4 action bar) ───

export type AgentArtifactActionKind =
  | 'save-to-library'
  | 'open-in-creator'
  | 'open-in-studio'
  | 'send-to-queue'
  | 'open-folder'
  | 'copy-path'
  // W9: web pages — the exported site folder + zip, and the browser preview.
  | 'export-site'
  | 'open-in-browser'
  // W8 Stage 5: freeze the session's winning path (up to this artifact) into
  // a flow proposal on the Flows canvas. Handled in the renderer over
  // FLOWS_FREEZE; the generic action path refuses it.
  | 'freeze-to-flow';

export interface AgentArtifactActionRequest {
  agentId: string;
  sessionId: string;
  artifactId: string;
  action: AgentArtifactActionKind;
  /** `open-in-studio` only: the Studio project the shot is imported into. The
   *  renderer knows it from `useOpenProject`; main will not guess one. */
  projectId?: string;
}

export interface AgentArtifactActionResponse {
  success: boolean;
  /** Where the action put the thing, when it produced one (library-relative). */
  relPath?: string;
  /** Screen the renderer should navigate to, when the action asks for one. */
  navigateTo?: 'creator' | 'studio' | 'render' | 'assets';
  /** `open-in-creator`: the project written for the target screen to open. */
  open?: { folderPath: string; versionPath: string };
  /** `export-site`: the absolute folder the site was written to. */
  path?: string;
  error?: string;
}

// ─── Viewer data (§1.5 "the viewer asks main to re-transpile and serve") ───

export interface AgentArtifactResolveRequest {
  agentId: string;
  sessionId: string;
  artifactId: string;
}

export interface AgentArtifactResolveResponse {
  success: boolean;
  /** `document`: the markdown body, read from the session workspace. */
  text?: string;
  /** `composition`: a live module url, re-transpiled when the store is cold. */
  moduleUrl?: string;
  /** `composition`: the files a builder version loads, as its player's `assets` prop (name key → url). */
  assets?: Record<string, string>;
  /** `video` / `image-set`: one servable url per file, in payload order. */
  assetUrls?: string[];
  error?: string;
}

// ─── Render jobs the renderer's queue owns (§1.5) ───

export interface AgentJobUpdateRequest {
  agentId: string;
  sessionId: string;
  /** The `job` artifact minted at submit time. */
  artifactId: string;
  status: AgentJobStatus;
  progress?: number;
  /** Where the queue wrote the file, on a completed render. */
  outputPath?: string;
  error?: string;
}

export interface AgentJobUpdateResponse {
  success: boolean;
  error?: string;
}

// ─── Memory proposals (§1.10) ───

export interface AgentMemoryProposalsGetRequest {
  agentId: string;
  sessionId: string;
}

export interface AgentMemoryProposalsGetResponse {
  success: boolean;
  proposals?: AgentMemoryProposal[];
  error?: string;
}

/**
 * The user's decision on a card. `scope` is the §1.10 line the AGENT never
 * gets to set: 'agent' stamps the entry with this agent's id, 'all' leaves it
 * app-wide so Studio and every other agent read it too. `edited` is the
 * edit-then-accept door — kind is fixed, only the text and aliases move.
 *
 * A store refusal (the rule cap) leaves the card PENDING so the user can make
 * room and retry, exactly as the Studio proposal path does.
 */
export interface AgentMemoryProposalResolveRequest {
  agentId: string;
  sessionId: string;
  proposalId: string;
  action: 'accept' | 'reject';
  scope?: AgentMemoryScope;
  edited?: {
    text: string;
    aliases?: string[];
  };
}

export interface AgentMemoryProposalResolveResponse {
  success: boolean;
  /** The saved record on accept. */
  memory?: StudioMemory;
  error?: string;
}
