import { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  Brain,
  Check,
  Download,
  RotateCcw,
  Scissors,
  Send,
  Sparkles,
  Square,
  Wrench,
} from 'lucide-react';
import type { AgentChatMessage, UseStudioAgentResult } from '../hooks/useStudioAgent';
import { useMemoryProposals } from '../hooks/useMemoryProposals';
import { useStylePromotions } from '../hooks/useStylePromotions';
import { useVocabularyProposals } from '../hooks/useVocabularyProposals';
import { usePresetProposals } from '../hooks/usePresetProposals';
import { MemoryDialog } from '@renderer/components/memory/MemoryDialog';
import { ModelPickerChip } from '@renderer/components/ModelPickerChip';
import { useProviderPicker } from '@renderer/hooks/useProviderPicker';
import type { StudioAgentSettings, StudioMediaAsset, StudioProposal } from '../types';
import { assetName } from '../services/agent-chat-format';
import { MemoryProposalCard } from './MemoryProposalCard';
import { StylePromotionCard } from './StylePromotionCard';
import { VocabularyProposalCard } from './VocabularyProposalCard';
import { PresetUpdateCard } from './PresetUpdateCard';
import { AgentReviewCard } from './AgentReviewCard';
import { FloatingMenu } from './timeline/FloatingMenu';
import { agentChatExportFileName, formatAgentChatMarkdown } from '../services/agent-chat-export';
import { useAgentDraft } from '../hooks/useAgentDraft';
import { useCopyToClipboard } from '@shared/hooks/useCopyToClipboard';

/** Warn when the next turn is estimated at ≥40% of the context budget. */
const CONTEXT_WARN_RATIO = 0.4;

/** Width the export menu lays out at with its four labels (right-anchored). */
const EXPORT_MENU_WIDTH = 210;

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

interface Props {
  projectId: string;
  /** For the exported transcript's header and file name. */
  projectName: string;
  agent: UseStudioAgentResult;
  /** The project's agent settings — the chip edits them (W1), so the choice
   *  applies to the next turn and sticks with the project. */
  settings: StudioAgentSettings;
  onSettingsChange: (patch: Partial<StudioAgentSettings>) => void;
  /** The project's media — names the joins on the learn card's cut block. */
  assets?: StudioMediaAsset[];
  /** Review cards inside the chat (1.5 sitting): the project's proposals and
   *  the same apply / reject the Inspector's review sections dispatch. */
  review?: ReviewActions;
}

export interface ReviewActions {
  proposals: StudioProposal[];
  onApply: (proposal: StudioProposal) => void;
  onReject: (proposal: StudioProposal) => void;
  /** Opens the full review (per-item vetoes, preview) in the Inspector. */
  onDetails: () => void;
}

/** The Assistant tab: chat with the editing agent. Cut proposals it creates
 *  land on the timeline + Inspector review flow — never applied directly. */
export function AgentPanel({ projectId, projectName, agent, settings, onSettingsChange, assets, review }: Props) {
  // The draft outlives this panel (item 4): the right panel unmounts it on
  // every tab switch, so the text is kept per project in sessionStorage.
  const { draft, setDraft, clear: clearDraft } = useAgentDraft(projectId);
  const [memoryOpen, setMemoryOpen] = useState(false);
  // Export chat (item 9): a small menu — copy or save, with or without the
  // tools' raw arguments/results. "Copied" flashes on the button for a moment.
  const [exportMenu, setExportMenu] = useState<{ x: number; y: number } | null>(null);
  const { copied, copy } = useCopyToClipboard();
  const [exportError, setExportError] = useState<string | null>(null);
  const scrollRef = useRef<HTMLDivElement>(null);
  const memoryProposals = useMemoryProposals(projectId);
  const stylePromotions = useStylePromotions(projectId);
  const vocabulary = useVocabularyProposals(projectId);
  const presetUpdates = usePresetProposals(projectId);
  const assetNames = useMemo(() => new Map((assets ?? []).map((a) => [a.id, assetName(a)])), [assets]);
  const { providers } = useProviderPicker();

  const { messages, busy, send, cancel, clear, contextUsage, toolsAvailable } = agent;

  useEffect(() => {
    const el = scrollRef.current;
    if (el) el.scrollTop = el.scrollHeight;
  }, [
    messages,
    memoryProposals.proposals.length,
    stylePromotions.proposals.length,
    vocabulary.proposals.length,
    presetUpdates.proposals.length,
  ]);

  const submit = () => {
    const text = draft.trim();
    if (!text || busy) return;
    clearDraft();
    void send(text);
  };

  const exportChat = async (action: string) => {
    setExportMenu(null);
    setExportError(null);
    const includeToolDetails = action.endsWith('-full');
    const now = new Date();
    const markdown = formatAgentChatMarkdown(
      messages,
      { projectName, exportedAt: now, providerId: settings.providerId, model: settings.model },
      { includeToolDetails },
    );
    try {
      if (action.startsWith('copy')) {
        if (!(await copy(markdown))) setExportError('Could not copy to the clipboard');
        return;
      }
      const res = await window.api.dialogSave({
        defaultName: agentChatExportFileName(projectName, now),
        filters: [{ name: 'Markdown', extensions: ['md'] }],
        content: markdown,
      });
      if (!res.success && !res.canceled) setExportError(res.error ?? 'Could not save the chat.');
    } catch (err) {
      setExportError(err instanceof Error ? err.message : 'Could not export the chat.');
    }
  };

  return (
    <div className="flex flex-col h-full">
      <div ref={scrollRef} className="flex-1 min-h-0 overflow-y-auto px-2.5 py-2 space-y-2.5">
        {messages.length === 0 &&
        memoryProposals.proposals.length === 0 &&
        stylePromotions.proposals.length === 0 &&
        vocabulary.proposals.length === 0 &&
        presetUpdates.proposals.length === 0 ? (
          <EmptyState />
        ) : (
          messages.map((m) => <MessageRow key={m.id} message={m} review={review} />)
        )}
        {memoryProposals.proposals.map((p) => (
          <MemoryProposalCard
            key={p.id}
            proposal={p}
            sameKindActive={memoryProposals.sameKindActive(p)}
            error={memoryProposals.error}
            resolving={memoryProposals.resolving}
            onAccept={(edited) => void memoryProposals.accept(p, edited)}
            onReject={() => void memoryProposals.reject(p)}
          />
        ))}
        {stylePromotions.proposals.map((p) => (
          <StylePromotionCard
            key={p.id}
            proposal={p}
            error={stylePromotions.error}
            resolving={stylePromotions.resolving}
            onAccept={() => void stylePromotions.accept(p)}
            onReject={() => void stylePromotions.reject(p)}
          />
        ))}
        {vocabulary.proposals.map((p) => (
          <VocabularyProposalCard
            key={p.id}
            proposal={p}
            error={vocabulary.error}
            resolving={vocabulary.resolving}
            onAccept={(terms) => void vocabulary.accept(p, terms)}
            onReject={() => void vocabulary.reject(p)}
          />
        ))}
        {presetUpdates.proposals.map((p) => (
          <PresetUpdateCard
            key={p.id}
            proposal={p}
            error={presetUpdates.error}
            resolving={presetUpdates.resolving}
            onAccept={() => void presetUpdates.accept(p)}
            onReject={() => void presetUpdates.reject(p)}
            assetNames={assetNames}
          />
        ))}
        {presetUpdates.lastOutcome && presetUpdates.proposals.length === 0 && (
          <div className="text-[10px] text-text-dim px-1" data-preset-update-outcome>
            Preset &ldquo;{presetUpdates.lastOutcome.presetName}&rdquo; updated
            {presetUpdates.lastOutcome.knobsChanged > 0
              ? ` · ${presetUpdates.lastOutcome.knobsChanged} knob${presetUpdates.lastOutcome.knobsChanged === 1 ? '' : 's'} changed`
              : ' · knobs unchanged'}
            {' · a "Learned from" section was added to its PRESET.md'}
          </div>
        )}
        {vocabulary.lastOutcome && vocabulary.proposals.length === 0 && (
          <div className="text-[10px] text-text-dim px-1" data-vocabulary-outcome>
            Brand vocabulary updated
            {vocabulary.lastOutcome.added.length > 0 ? ` · added ${vocabulary.lastOutcome.added.join(', ')}` : ''}
            {vocabulary.lastOutcome.merged.length > 0 ? ` · aliases added to ${vocabulary.lastOutcome.merged.join(', ')}` : ''}
            {vocabulary.lastOutcome.retiredMemories > 0
              ? ` · ${vocabulary.lastOutcome.retiredMemories} memor${vocabulary.lastOutcome.retiredMemories === 1 ? 'y' : 'ies'} retired`
              : ''}
          </div>
        )}
      </div>

      <div className="p-2.5 shrink-0" style={{ borderTop: '0.5px solid var(--color-border)' }}>
        {contextUsage.ratio >= CONTEXT_WARN_RATIO && (
          <div className="flex items-start gap-1.5 rounded-[8px] bg-accent-amber/10 px-2 py-1.5 mb-1.5 text-[10px] text-accent-amber leading-snug">
            <AlertTriangle size={11} strokeWidth={1.75} className="shrink-0 mt-[1px]" />
            <span>
              Long session — the next turn carries roughly {Math.min(999, Math.round(contextUsage.ratio * 100))}%
              of the assistant&rsquo;s context (transcripts + recent chat). Starting a new
              conversation (↺) after applying cuts keeps it sharp — the old one is kept on disk.
            </span>
          </div>
        )}
        <div
          className="rounded-[12px] border border-border-input bg-app-surface px-2 py-1.5 focus-within:border-accent/50"
        >
          <textarea
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && !e.shiftKey) {
                e.preventDefault();
                submit();
              }
            }}
            rows={2}
            placeholder="Describe an edit… e.g. “do an editorial pass — cut retakes and fillers”"
            className="w-full resize-none bg-transparent text-[11px] text-text-primary placeholder:text-text-dim outline-none leading-snug"
          />
          <div className="flex items-center gap-1 pt-1">
            <ModelPickerChip
              providers={providers}
              providerId={settings.providerId ?? ''}
              onProviderChange={(providerId) =>
                onSettingsChange({ providerId: providerId || undefined, shotModel: undefined })
              }
              model={settings.model ?? ''}
              onModelChange={(model) => onSettingsChange({ model: model || undefined })}
              thinking={settings.thinking ?? 'off'}
              onThinkingChange={(level) =>
                onSettingsChange({ thinking: level === 'off' ? undefined : level })
              }
              appDefaultLabel="App default"
              disabled={busy}
            />
            <div className="flex-1" />
            <IconAction title="Memory — rules, names, and profile the assistant follows" onClick={() => setMemoryOpen(true)}>
              <Brain size={12} strokeWidth={1.75} />
            </IconAction>
            {messages.length > 0 && (
              <span data-agent-export>
                <IconAction
                  title={copied ? 'Copied' : 'Export chat — copy or save the conversation as Markdown'}
                  onClick={(event) => {
                    // Anchor the menu's right edge to the button — the composer sits
                    // at the window's right edge, so a left-anchored menu is clipped.
                    const rect = (event.currentTarget as HTMLElement).getBoundingClientRect();
                    setExportMenu({ x: Math.max(8, rect.right - EXPORT_MENU_WIDTH), y: rect.top });
                  }}
                >
                  {copied ? (
                    <Check size={12} strokeWidth={2} className="text-accent-green" />
                  ) : (
                    <Download size={12} strokeWidth={1.75} />
                  )}
                </IconAction>
              </span>
            )}
            {messages.length > 0 && !busy && (
              <IconAction title="New conversation — the current one is kept on disk" onClick={clear}>
                <RotateCcw size={12} strokeWidth={1.75} />
              </IconAction>
            )}
            {busy ? (
              <IconAction title="Stop the assistant" onClick={cancel} tone="stop">
                <Square size={12} strokeWidth={1.75} />
              </IconAction>
            ) : (
              <IconAction title="Send (Enter)" onClick={submit} tone="send" disabled={draft.trim().length === 0}>
                <Send size={12} strokeWidth={1.75} />
              </IconAction>
            )}
          </div>
        </div>
        {exportError && (
          <div className="pt-1 text-[10px] text-accent-red" data-agent-export-error>
            {exportError}
          </div>
        )}
      </div>

      {exportMenu && (
        <FloatingMenu
          x={exportMenu.x}
          y={exportMenu.y - 8 - 4 * 26}
          items={[
            { id: 'copy-messages', label: 'Copy chat' },
            { id: 'copy-full', label: 'Copy chat + tool details' },
            { id: 'save-messages', label: 'Save chat as Markdown…' },
            { id: 'save-full', label: 'Save chat + tool details…' },
          ]}
          onPick={(id) => void exportChat(id)}
          onClose={() => setExportMenu(null)}
        />
      )}

      <MemoryDialog
        isOpen={memoryOpen}
        onClose={() => setMemoryOpen(false)}
        {...(toolsAvailable !== undefined ? { canPropose: toolsAvailable } : {})}
      />
    </div>
  );
}

function EmptyState() {
  return (
    <div className="flex flex-col items-center justify-center h-full gap-2.5 text-center px-3">
      <Sparkles size={26} strokeWidth={1.25} className="text-text-ghost" />
      <div className="font-display text-[12px] font-semibold tracking-[-0.01em] text-text-primary">Editing assistant</div>
      <div className="text-[11px] text-text-dim leading-snug max-w-[220px]">
        Ask for an editorial pass over a transcribed clip — retakes, false starts, and filler words
        come back as a cut proposal you review on the timeline before anything applies.
      </div>
    </div>
  );
}

function MessageRow({ message, review }: { message: AgentChatMessage; review?: ReviewActions }) {
  const proposal = message.proposalId
    ? review?.proposals.find((p) => p.id === message.proposalId)
    : undefined;
  if (message.role === 'user') {
    return (
      <div className="flex justify-end">
        <div
          className="max-w-[85%] rounded-[12px] rounded-br-[3px] bg-app-active px-2.5 py-1.5 text-[11px] text-text-primary whitespace-pre-wrap leading-snug"
        >
          {message.text}
        </div>
      </div>
    );
  }
  return (
    <div className="space-y-1">
      {message.toolCalls?.map((call, i) => (
        <div key={i} className="flex items-center gap-1 text-[10px] text-text-muted">
          <Wrench size={10} strokeWidth={1.75} className="shrink-0" />
          <span className="truncate">
            {TOOL_LABELS[call.tool] ?? call.tool}
            {call.detail ? ` — ${call.detail}` : ''}
          </span>
        </div>
      ))}
      {proposal && review ? (
        <AgentReviewCard
          proposal={proposal}
          onApply={() => review.onApply(proposal)}
          onReject={() => review.onReject(proposal)}
          onDetails={review.onDetails}
        />
      ) : message.proposalNote && (
        <div className="flex items-center gap-1.5 rounded-[7px] bg-accent-blue/[0.08] px-2 py-1 text-[10px] text-accent-blue">
          <Scissors size={11} strokeWidth={1.75} className="shrink-0" />
          <span>{message.proposalNote}</span>
        </div>
      )}
      {(message.text || message.pending) && (
        <div
          className={`text-[11px] whitespace-pre-wrap leading-snug ${
            message.error ? 'text-accent-red' : 'text-text-secondary'
          }`}
        >
          {message.text || <span className="text-text-ghost">Thinking…</span>}
          {message.pending && message.text ? <span className="animate-pulse"> ▍</span> : null}
        </div>
      )}
    </div>
  );
}

function IconAction({
  title,
  onClick,
  children,
  tone,
  disabled,
}: {
  title: string;
  onClick: (event: React.MouseEvent<HTMLButtonElement>) => void;
  children: React.ReactNode;
  /** Look only. `send`: the composer's one spectrum control. `stop`: outlined red, never a hero. */
  tone?: 'send' | 'stop';
  disabled?: boolean;
}) {
  return (
    <button
      title={title}
      onClick={onClick}
      disabled={disabled}
      className={`flex items-center justify-center w-[22px] h-[22px] rounded-[7px] disabled:opacity-40 ${
        tone === 'send'
          ? 'bg-spectrum text-on-accent hover:brightness-110 disabled:hover:brightness-100'
          : tone === 'stop'
            ? 'text-accent-red ring-1 ring-inset ring-accent-red/45 hover:bg-accent-red/10 transition-colors'
            : 'text-text-muted hover:bg-app-hover hover:text-text-secondary transition-colors'
      }`}
    >
      {children}
    </button>
  );
}
