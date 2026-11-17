// F2: importing a `.vidtsxflow` — double-clicked, picked or dropped — asks
// first, the way an agent package does (`ImportAgentDialog`). Main has already
// READ the package (`flowsImport` answered `needsConfirm: 'install'` with a
// preview) and written nothing; Install sends the second call with
// `confirmInstall`, Cancel sends nothing, so nothing lands on disk.

import { X } from 'lucide-react';
import type { FlowImportPreview } from '@shared/ipc/types';
import { importTagForFlow } from '../services/flow-trust';

interface Props {
  preview: FlowImportPreview;
  installing: boolean;
  onInstall: () => void;
  onCancel: () => void;
}

const NEED_LABELS: Record<string, string> = {
  'image-provider': 'Generates images with your image provider',
  'video-provider': 'Generates video with your video provider',
  'audio-provider': 'Generates audio with your audio provider',
  'agent-provider': 'Runs AI steps with your AI provider',
};

export function ImportFlowDialog({ preview, installing, onInstall, onCancel }: Props) {
  const tag = importTagForFlow(preview);
  const needs = preview.needs.map((need) => NEED_LABELS[need] ?? `Needs: ${need}`);

  return (
    <div className="fixed inset-0 z-[100] flex items-center justify-center bg-scrim backdrop-blur-[3px] p-6" onClick={onCancel}>
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-[440px] rounded-[14px] bg-app-surface border border-border-hover shadow-dialog"
        data-flow-import-dialog
      >
        <div className="flex items-center justify-between px-3 h-[40px] border-b border-app-border">
          <span className="font-display text-[13px] font-semibold text-text-primary">Import a flow</span>
          <button onClick={onCancel} title="Close" className="text-text-muted hover:text-text-primary">
            <X size={14} strokeWidth={1.75} />
          </button>
        </div>

        <div className="p-3 space-y-3">
          <div className="flex items-baseline gap-2">
            <span className="text-[13px] font-medium text-text-primary">{preview.name}</span>
            <span className="text-[10px] text-text-dim">{preview.version}</span>
          </div>
          {preview.description ? <div className="text-[11px] text-text-secondary leading-snug">{preview.description}</div> : null}
          <div className="flex items-center gap-2">
            <span className={`text-[10px] ${tag.tone === 'accent' ? 'text-accent-light' : 'text-accent-amber'}`} data-flow-trust={tag.id}>
              {tag.label}
            </span>
            <span className="text-[10px] text-text-dim">by {preview.author}</span>
          </div>
          {tag.notice ? (
            <div className="rounded-[6px] bg-accent-amber/10 px-2 py-1.5 text-[10px] leading-snug text-accent-amber">
              {tag.notice}
            </div>
          ) : null}
          {preview.licensee ? <div className="text-[10px] text-text-dim">Licensed to {preview.licensee}</div> : null}
          <div>
            <div className="text-[11px] font-medium text-text-muted mb-1">What it does</div>
            <div className="text-[11px] text-text-secondary leading-snug">
              {preview.steps} {preview.steps === 1 ? 'step' : 'steps'}
            </div>
            {needs.map((label) => (
              <div key={label} className="text-[11px] text-text-secondary leading-snug">
                {label}
              </div>
            ))}
          </div>
        </div>

        <div className="flex items-center justify-end gap-2 px-3 py-2 border-t border-app-border">
          <button
            onClick={onCancel}
            className="rounded-[8px] border border-border-hover px-2.5 py-1 text-[11px] text-text-secondary hover:bg-app-hover"
          >
            Cancel
          </button>
          <button
            onClick={onInstall}
            disabled={installing}
            className="rounded-[8px] bg-spectrum px-2.5 py-1 text-[11px] font-bold text-on-accent hover:brightness-110 disabled:opacity-40 disabled:hover:brightness-100"
          >
            {installing ? 'Installing…' : 'Install'}
          </button>
        </div>
      </div>
    </div>
  );
}
