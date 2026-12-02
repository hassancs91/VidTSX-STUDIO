import { useEffect, useMemo, useRef, useState } from 'react';
import { AlertTriangle, Brain, Check, Download, RotateCcw, Send, Square } from 'lucide-react';
import type { UseStudioAgentResult } from '../hooks/useStudioAgent';
import { useMemoryProposals } from '../hooks/useMemoryProposals';
import { useStylePromotions } from '../hooks/useStylePromotions';
import { useVocabularyProposals } from '../hooks/useVocabularyProposals';
import { usePresetProposals } from '../hooks/usePresetProposals';
import { MemoryDialog } from '@renderer/components/memory/MemoryDialog';
import { ModelPickerChip } from '@renderer/components/ModelPickerChip';
import { useProviderPicker } from '@renderer/hooks/useProviderPicker';
import type { StudioAgentSettings, StudioMediaAsset } from '../types';
import { assetName } from '../services/agent-chat-format';
import { MemoryProposalCard } from './MemoryProposalCard';
import { StylePromotionCard } from './StylePromotionCard';
import { VocabularyProposalCard } from './VocabularyProposalCard';
import { PresetUpdateCard } from './PresetUpdateCard';
import { AgentMessageRow, type ReviewActions } from './AgentMessageRow';
import { AgentEmptyState, AgentIconAction } from './AgentPanelParts';
import { FloatingMenu } from './timeline/FloatingMenu';
import { agentChatExportFileName, formatAgentChatMarkdown } from '../services/agent-chat-export';
import { useAgentDraft } from '../hooks/useAgentDraft';
import { useCopyToClipboard } from '@shared/hooks/useCopyToClipboard';

/** Warn when the next turn is estimated at ≥40% of the context budget. */
const CONTEXT_WARN_RATIO = 0.4;

/** Width the export menu lays out at with its four labels (right-anchored). */
const EXPORT_MENU_WIDTH = 210;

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
          <AgentEmptyState />
        ) : (
          messages.map((m) => <AgentMessageRow key={m.id} message={m} review={review} />)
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
            <AgentIconAction title="Memory — rules, names, and profile the assistant follows" onClick={() => setMemoryOpen(true)}>
              <Brain size={12} strokeWidth={1.75} />
            </AgentIconAction>
            {messages.length > 0 && (
              <span data-agent-export>
                <AgentIconAction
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
                </AgentIconAction>
              </span>
            )}
            {messages.length > 0 && !busy && (
              <AgentIconAction title="New conversation — the current one is kept on disk" onClick={clear}>
                <RotateCcw size={12} strokeWidth={1.75} />
              </AgentIconAction>
            )}
            {busy ? (
              <AgentIconAction title="Stop the assistant" onClick={cancel} tone="stop">
                <Square size={12} strokeWidth={1.75} />
              </AgentIconAction>
            ) : (
              <AgentIconAction title="Send (Enter)" onClick={submit} tone="send" disabled={draft.trim().length === 0}>
                <Send size={12} strokeWidth={1.75} />
              </AgentIconAction>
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
