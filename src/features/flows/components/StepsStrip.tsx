import { useState } from 'react';
import { ChevronDown, ChevronRight, CheckCircle2, AlertCircle, Loader2, Pause, Circle, MinusCircle } from 'lucide-react';
import type { FlowDoc, FlowNodeRunState, FlowPortValue, NodeSpec } from '@shared/types/flows';
import type { RunState } from '../hooks/useFlowRun';

interface Props {
  doc: FlowDoc;
  specs: Record<string, NodeSpec>;
  runState: RunState;
  selectedArtifactId: string | null;
  onSelect: (artifactId: string) => void;
}

function StatusIcon({ status }: { status: FlowNodeRunState['status'] }) {
  switch (status) {
    case 'done':
      return <CheckCircle2 size={11} strokeWidth={1.8} className="text-accent-green" />;
    case 'error':
      return <AlertCircle size={11} strokeWidth={1.8} className="text-accent-red" />;
    case 'running':
      return <Loader2 size={11} strokeWidth={1.8} className="animate-spin text-accent" />;
    case 'paused':
      return <Pause size={11} strokeWidth={1.8} className="text-accent" />;
    case 'skipped':
      return <MinusCircle size={11} strokeWidth={1.8} className="text-text-dim" />;
    default:
      return <Circle size={11} strokeWidth={1.8} className="text-text-ghost" />;
  }
}

/** The node's primary output as one short line, and its artifact id if it has one. */
function summarise(value: FlowPortValue | undefined): { text: string; artifactId: string | null } {
  if (!value) return { text: '', artifactId: null };
  if (value.kind === 'artifact') return { text: value.artifactKind, artifactId: value.artifactId };
  return { text: String(value.value).slice(0, 60), artifactId: null };
}

/**
 * Earlier nodes' outputs in a collapsible strip (flows plan §1.4), so a user
 * can inspect intermediate results without opening the canvas. Clicking a
 * step with an artifact shows it in the viewer above.
 */
export function StepsStrip({ doc, specs, runState, selectedArtifactId, onSelect }: Props) {
  const [open, setOpen] = useState(true);
  const steps = doc.graph.nodes.map((node) => {
    const spec = specs[node.toolId];
    const state = runState.nodes[node.id];
    const primary = spec?.outputs[0]?.id;
    const { text, artifactId } = summarise(primary && state?.outputs ? state.outputs[primary] : undefined);
    const thumb = artifactId ? runState.assetUrls[artifactId]?.[0] : undefined;
    // P3 part 7 (D-4): a running step shows its latest progress line (a build's round and phase).
    const progress = state?.status === 'running' ? state.progress : undefined;
    return { node, label: spec?.label ?? node.toolId, state, text, artifactId, thumb, progress };
  });
  const done = steps.filter((s) => s.state?.status === 'done').length;

  return (
    <div className="shrink-0 bg-app-surface" style={{ borderTop: '0.5px solid var(--color-border)' }} data-steps-strip>
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        className="flex items-center gap-1.5 w-full px-2.5 h-[26px] text-[11px] text-text-muted hover:bg-app-hover focus-visible:-outline-offset-2"
      >
        {open ? <ChevronDown size={11} strokeWidth={2} /> : <ChevronRight size={11} strokeWidth={2} />}
        Steps
        <span className="font-mono text-text-dim">
          {done}/{steps.length}
        </span>
      </button>
      {open && (
        <div className="flex gap-1.5 px-2.5 pb-2 overflow-x-auto">
          {steps.map(({ node, label, state, text, artifactId, thumb, progress }) => {
            const selected = artifactId !== null && artifactId === selectedArtifactId;
            // Look only: the step in progress has a cyan edge; the step on show has the fringe.
            const working = state?.status === 'running' || state?.status === 'paused';
            const edge = selected
              ? 'var(--color-border-hover)'
              : working
                ? 'color-mix(in srgb, var(--color-accent) 55%, transparent)'
                : 'var(--color-border-input)';
            const clickable = artifactId !== null;
            return (
              <button
                key={node.id}
                type="button"
                disabled={!clickable}
                onClick={() => artifactId && onSelect(artifactId)}
                title={state?.error ?? progress ?? text}
                className={`flex flex-col shrink-0 w-[112px] rounded-[8px] p-1.5 text-left transition-colors focus-visible:-outline-offset-2 ${
                  selected ? 'bg-app-active shadow-fringe' : clickable ? 'bg-app-raise hover:bg-app-hover' : 'bg-app-raise'
                } disabled:cursor-default`}
                style={{ border: `0.5px solid ${edge}` }}
                data-step={node.id}
                data-step-status={state?.status ?? 'idle'}
              >
                <div className="h-[40px] rounded-[5px] bg-app-deep overflow-hidden flex items-center justify-center">
                  {progress ? (
                    <span className="text-[9px] leading-tight text-text-muted line-clamp-3 px-1" data-step-progress>
                      {progress}
                    </span>
                  ) : thumb ? (
                    <img src={thumb} alt={label} className="w-full h-full object-cover" />
                  ) : (
                    <span className="text-[10px] text-text-dim truncate px-1">{text || '—'}</span>
                  )}
                </div>
                <div className="flex items-center gap-1 mt-1 min-w-0">
                  <StatusIcon status={state?.status ?? 'idle'} />
                  <span className={`text-[10px] truncate ${selected ? 'text-text-primary font-semibold' : 'text-text-secondary'}`}>{label}</span>
                </div>
                {node.pause && <span className="text-[9px] text-text-dim">pause</span>}
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}
