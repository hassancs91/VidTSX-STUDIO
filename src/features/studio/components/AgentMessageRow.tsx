// One row of the Studio assistant's chat: the user's bubble, or the
// assistant's turn — its tool activity, the review card the turn made, and
// the reply rendered as Markdown (1.5 sitting: "make the assistant chat look
// professional").

import { AlertTriangle, Check, Loader2, Scissors } from 'lucide-react';
import type { AgentChatMessage } from '../hooks/useStudioAgent';
import type { StudioProposal } from '../types';
import { chatDisplayText } from '../services/agent-chat-markdown';
import { AgentReviewCard } from './AgentReviewCard';
import { AgentMarkdown } from './AgentMarkdown';

/** Friendly labels for agent tool events; unknown tools show their raw name. */
const TOOL_LABELS: Record<string, string> = {
  get_transcript: 'Reading transcript',
  list_shots: 'Checking the shot pool',
  propose_cuts: 'Proposing cuts',
  generate_tsx_shot: 'Generating shot',
  propose_shots: 'Proposing shots',
  generate_image: 'Generating image',
  remove_background: 'Removing background',
  capture_webpage: 'Capturing webpage',
  capture_scripted: 'Capturing webpage states',
  propose_memory: 'Proposing a memory',
  propose_style_promotion: 'Proposing a brand promotion',
  // W3: the end-to-end steps.
  transcribe_asset: 'Transcribing',
  run_auto_cut: 'Running Auto Cut',
  generate_video: 'Generating video',
  insert_asset: 'Proposing an insert',
  list_assets: 'Listing assets',
  get_brand: 'Reading the brand',
  set_captions: 'Setting captions',
  accept_proposal: 'Applying the proposal',
  export_project: 'Queuing the export',
  // W4: script and vocabulary.
  get_script: 'Reading the script',
  propose_vocabulary: 'Proposing vocabulary',
  // W5: editing presets.
  get_preset: 'Reading the preset',
  propose_preset_update: 'Learning from this video',
  // W2b: sound effects and music.
  generate_sfx: 'Generating a sound effect',
  generate_music: 'Generating music',
};

export interface ReviewActions {
  proposals: StudioProposal[];
  onApply: (proposal: StudioProposal) => void;
  onReject: (proposal: StudioProposal) => void;
  /** Opens the full review (per-item vetoes, preview) in the Inspector. */
  onDetails: () => void;
}

export function AgentMessageRow({ message, review }: { message: AgentChatMessage; review?: ReviewActions | undefined }) {
  if (message.role === 'user') {
    return (
      <div className="flex justify-end pl-6" data-agent-message="user">
        <div className="max-w-full rounded-[12px] rounded-br-[3px] bg-app-active px-2.5 py-1.5 text-[11px] leading-relaxed text-text-primary whitespace-pre-wrap break-words">
          {message.text}
        </div>
      </div>
    );
  }

  const proposal = message.proposalId ? review?.proposals.find((p) => p.id === message.proposalId) : undefined;
  const calls = message.toolCalls ?? [];
  const text = chatDisplayText(message.text, message.pending);
  return (
    <div className="space-y-1.5" data-agent-message="assistant">
      {calls.length > 0 && (
        <div className="space-y-[3px] pl-2" style={{ borderLeft: '1px solid var(--color-border)' }} data-agent-tool-calls>
          {calls.map((call, i) => {
            const running = message.pending && i === calls.length - 1 && !text;
            return (
              <div key={i} className="flex items-center gap-1.5 text-[10px] text-text-muted min-w-0">
                {running ? (
                  <Loader2 size={10} strokeWidth={2} className="shrink-0 animate-spin text-accent-blue" />
                ) : (
                  <Check size={10} strokeWidth={2} className="shrink-0 text-text-dim" />
                )}
                <span className={`shrink-0 ${running ? 'text-text-secondary' : ''}`}>
                  {TOOL_LABELS[call.tool] ?? call.tool}
                </span>
                {call.detail ? <span className="truncate text-text-dim">{call.detail}</span> : null}
              </div>
            );
          })}
        </div>
      )}
      {proposal && review ? (
        <AgentReviewCard
          proposal={proposal}
          onApply={() => review.onApply(proposal)}
          onReject={() => review.onReject(proposal)}
          onDetails={review.onDetails}
        />
      ) : (
        message.proposalNote && (
          <div className="flex items-center gap-1.5 rounded-[7px] bg-accent-blue/[0.08] px-2 py-1 text-[10px] text-accent-blue">
            <Scissors size={11} strokeWidth={1.75} className="shrink-0" />
            <span>{message.proposalNote}</span>
          </div>
        )
      )}
      {message.error ? (
        <div className="flex items-start gap-1.5 rounded-[8px] bg-accent-red/[0.08] px-2 py-1.5 text-[11px] leading-snug text-accent-red">
          <AlertTriangle size={11} strokeWidth={1.75} className="mt-[2px] shrink-0" />
          <span className="whitespace-pre-wrap break-words">{text || 'Something went wrong.'}</span>
        </div>
      ) : text ? (
        <div className="text-[11px] leading-relaxed text-text-secondary">
          <AgentMarkdown text={text} caret={message.pending === true} />
        </div>
      ) : message.pending ? (
        <div className="flex items-center gap-1 text-[11px] text-text-ghost" data-agent-thinking>
          <span>Thinking</span>
          <span className="inline-flex gap-[2px]">
            <span className="h-[3px] w-[3px] rounded-full bg-current animate-pulse" />
            <span className="h-[3px] w-[3px] rounded-full bg-current animate-pulse [animation-delay:150ms]" />
            <span className="h-[3px] w-[3px] rounded-full bg-current animate-pulse [animation-delay:300ms]" />
          </span>
        </div>
      ) : null}
    </div>
  );
}
