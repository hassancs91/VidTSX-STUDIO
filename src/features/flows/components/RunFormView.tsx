import { useEffect, useMemo, useState } from 'react';
import { AlertTriangle, Play, RotateCcw, Square } from 'lucide-react';
import type { InteractionReply } from '@shared/types/agents';
import type { FlowDoc, FlowRunMode, NodeSpec } from '@shared/types/flows';
import { hasPauseNode, initialParamValues, missingRequiredParams } from '@shared/flows/params';
import { BrandSelect } from '@renderer/components/agents/BrandSelect';
import { useAgentBrandList } from '@renderer/hooks/agents/useAgentBrandList';
import { useToast } from '@renderer/contexts/ToastContext';
import { isRunActive, type RunOptions, type RunState } from '../hooks/useFlowRun';
import { needLabel } from '../services/node-style';
import { ModeSwitch } from './ModeSwitch';
import { ParamField } from './ParamField';
import { PauseCard } from './PauseCard';
import { PricedStepsLine } from './PricedStepsLine';
import { RunOutputs } from './RunOutputs';

interface Props {
  doc: FlowDoc;
  specs: Record<string, NodeSpec>;
  runState: RunState;
  /** Prefilled params (§12 open question 1) — a handoff from Library, Video Studio or Stage 4. */
  prefill?: Record<string, unknown>;
  onRun: (options: RunOptions) => void;
  onCancel: () => void;
  onResume: () => void;
  onReply: (reply: InteractionReply) => Promise<string | null>;
}

/** Nodes whose capability gate is unmet — the "needs" chip and the Run block. */
function unmetNeeds(doc: FlowDoc, specs: Record<string, NodeSpec>): string[] {
  const needs = new Set<string>();
  for (const node of doc.graph.nodes) {
    const spec = specs[node.toolId];
    if (spec?.available === false) for (const n of spec.needs ?? []) needs.add(n);
  }
  return [...needs];
}

// The run footer as the mockup draws it: the main button fills the column
// (30 px high) and the status line sits centered under it. `false` gives back
// the old row (26 px buttons on the left, the line beside them).
const RUN_FOOTER_STACKED = true;
const FOOTER_BTN = RUN_FOOTER_STACKED ? 'h-[30px] justify-center' : 'h-[26px]';
const SECONDARY = `flex items-center gap-1.5 ${FOOTER_BTN} px-3 rounded-[8px] text-[11px] text-text-secondary hover:bg-app-hover hover:text-text-primary disabled:opacity-40`;
// Cancel stops a run: the app's one outlined-red style (mockup batch 3, decision D11).
const DANGER = `flex items-center gap-1.5 ${FOOTER_BTN} px-3 rounded-[8px] text-[11px] font-semibold text-accent-red hover:bg-accent-red/10 ${RUN_FOOTER_STACKED ? 'flex-1' : ''}`;
const DANGER_BORDER = { border: '0.5px solid color-mix(in srgb, var(--color-accent-red) 45%, transparent)' } as const;
// Run: the one hero of the run view.
const HERO = `flex items-center gap-1.5 ${FOOTER_BTN} px-3 rounded-[8px] bg-spectrum text-on-accent hover:brightness-110 text-[11px] font-bold disabled:opacity-40 disabled:hover:brightness-100 ${RUN_FOOTER_STACKED ? 'flex-1' : ''}`;

/**
 * The run form (flows plan §1.4): `params` in order with the shared field
 * components, the brand picker beside the mode switch, the priced-steps
 * line, Run / Cancel / Resume, and the outputs pane on the right. While a
 * checkpoint waits its card takes the params' place, so nothing covers the
 * viewer (P3 part 7 follow-up 3(a)).
 */
export function RunFormView({ doc, specs, runState, prefill, onRun, onCancel, onResume, onReply }: Props) {
  const { showToast } = useToast();
  const pausable = hasPauseNode(doc);
  const [values, setValues] = useState<Record<string, unknown>>(() => initialParamValues(doc.params, prefill));
  const [mode, setMode] = useState<FlowRunMode>(pausable ? 'attended' : 'unattended');
  // Run-level brand (§0.1 item 9): undefined = library default, null = none.
  // A frozen flow starts on the session's brand (W8 Stage 5, `origin.brandId`).
  const [brandId, setBrandId] = useState<string | null | undefined>(doc.origin?.brandId);
  const brandList = useAgentBrandList();

  // A param added or removed on the canvas shows up here without a reload.
  useEffect(() => {
    setValues((prev) => ({ ...initialParamValues(doc.params, prefill), ...prev }));
  }, [doc.params, prefill]);
  useEffect(() => {
    if (!pausable) setMode('unattended');
  }, [pausable]);

  const active = isRunActive(runState.status);
  const missing = useMemo(() => missingRequiredParams(doc.params, values), [doc.params, values]);
  const needs = useMemo(() => unmetNeeds(doc, specs), [doc, specs]);
  const blocked = missing.length > 0 ? `${missing[0].label} is required` : needs.length > 0 ? `Needs ${needs.map(needLabel).join(', ')}` : null;
  const effectiveBrand = brandId === undefined ? (brandList.defaultBrandId ?? null) : brandId;
  const pending = runState.pending;

  return (
    <div className="flex h-full min-h-0" data-run-form data-run-form-status={runState.status}>
      <aside className="w-[340px] shrink-0 flex flex-col bg-app-surface" style={{ borderRight: '0.5px solid var(--color-border)' }}>
        <div className="flex-1 min-h-0 overflow-y-auto p-3 flex flex-col gap-3">
          {doc.description ? <p className="shrink-0 text-[11px] text-text-secondary leading-snug">{doc.description}</p> : null}
          {pending ? (
            <PauseCard
              pending={pending}
              node={runState.nodes[pending.nodeId]}
              artifacts={runState.artifacts}
              assetUrls={runState.assetUrls}
              busy={runState.replying}
              revises={Boolean(specs[doc.graph.nodes.find((n) => n.id === pending.nodeId)?.toolId ?? '']?.revisesOnRetry)}
              onReply={(reply) =>
                void onReply(reply).then((err) => {
                  if (err) showToast(err, 'error');
                })
              }
            />
          ) : doc.params.length === 0 ? (
            <p className="text-[11px] text-text-dim leading-snug">
              This flow has no parameters — every value is fixed on the canvas. Expose a field from the Edit view to ask for it here.
            </p>
          ) : (
            doc.params.map((param) => (
              <ParamField
                key={param.id}
                param={param}
                value={values[param.id]}
                onChange={(next) => setValues((prev) => ({ ...prev, [param.id]: next }))}
                disabled={active}
              />
            ))
          )}
        </div>

        <div className="shrink-0 p-3 flex flex-col gap-2.5" style={{ borderTop: '0.5px solid var(--color-border)' }}>
          <div className="flex items-center gap-2">
            <div className="flex-1 min-w-0">
              <BrandSelect
                brands={brandList.brands}
                brandId={effectiveBrand}
                onChange={(next) => setBrandId(next)}
                disabled={active || !brandList.loaded}
              />
            </div>
            {pausable && <ModeSwitch value={mode} onChange={setMode} disabled={active} />}
          </div>
          <PricedStepsLine doc={doc} specs={specs} />
          {needs.length > 0 && (
            <div className="flex items-center gap-1.5 text-[11px] text-accent-amber" data-needs-chip={needs.join(',')}>
              <AlertTriangle size={11} strokeWidth={2} />
              Needs {needs.map(needLabel).join(', ')} — add one in AI → Providers.
            </div>
          )}
          {runState.status === 'error' && runState.error ? (
            <div className="text-[11px] text-accent-red leading-snug" data-run-error>
              {runState.error}
            </div>
          ) : null}
          <div className={RUN_FOOTER_STACKED ? 'flex flex-wrap items-center gap-x-2 gap-y-1.5' : 'flex items-center gap-2'}>
            {active ? (
              <button onClick={onCancel} className={DANGER} style={DANGER_BORDER} data-run-cancel>
                <Square size={11} strokeWidth={2} />
                Cancel
              </button>
            ) : (
              <>
                <button
                  onClick={() => onRun({ mode, params: values, ...(brandId !== undefined ? { brandId } : {}) })}
                  disabled={blocked !== null}
                  title={blocked ?? (mode === 'attended' ? 'Run with checkpoints' : 'Run unattended')}
                  className={HERO}
                  data-run-start
                >
                  <Play size={11} strokeWidth={2} fill="currentColor" />
                  Run
                </button>
                {runState.resumable && (
                  <button onClick={onResume} className={SECONDARY} style={{ border: '0.5px solid var(--color-border-hover)' }} title="Rerun from the first step that did not finish" data-run-resume>
                    <RotateCcw size={11} strokeWidth={2} />
                    Resume
                  </button>
                )}
              </>
            )}
            <span className={`text-[10px] text-text-dim truncate min-w-0 ${RUN_FOOTER_STACKED ? 'basis-full text-center empty:hidden' : ''}`}>{active ? (runState.status === 'paused' ? 'Waiting for you' : 'Running…') : (blocked ?? '')}</span>
          </div>
        </div>
      </aside>

      <div className="flex-1 min-w-0">
        <RunOutputs doc={doc} specs={specs} runState={runState} />
      </div>
    </div>
  );
}
