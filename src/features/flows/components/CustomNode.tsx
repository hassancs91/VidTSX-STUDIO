import { useState } from 'react';
import { Handle, Position, type NodeProps } from 'reactflow';
import { AlertCircle, AlertTriangle, Loader2 } from 'lucide-react';
import type { FlowNodeRunStatus, FlowPortValue, NodeSpec, PortDef } from '@shared/types/flows';
import { useNodeSpec } from '../hooks/useNodeSpecs';
import { useNodeRunState, useRunArtifacts } from '../hooks/useFlowRun';
import { DATA_TYPE_COLOR, DATA_TYPE_LABEL, needLabel } from '../services/node-style';
import { drawnPorts } from '../services/port-visibility';
import type { FlowCanvasNodeData } from '../types';
import { NodeTrace } from './connection-effect/NodeTrace';
import { PortFizz, PortRings } from './connection-effect/PortSparks';
import { useNodeImpact, usePortEffect } from './connection-effect/usePortEffect';

const HANDLE_SIZE = 10;
/** The node's corner radius in px: the same number as its `rounded-[10px]` class. */
const NODE_RADIUS = 10;

/** A token at an alpha, for inline styles (the Tailwind `/NN` of a class). */
function tint(token: string, percent: number): string {
  return `color-mix(in srgb, var(${token}) ${percent}%, transparent)`;
}

// Prism node edges (mockup batch 3, `.nd`): a resting node has the input-line
// edge; a running node a cyan one; a finished node keeps the resting edge and
// says "done" with its mint dot only. To give a finished node a mint edge
// again, set `done` to 'var(--color-accent-green)'.
const REST_BORDER = 'var(--color-border-input)';
const STATUS_BORDER: Record<FlowNodeRunStatus, string> = {
  idle: REST_BORDER,
  running: tint('--color-accent', 55),
  paused: tint('--color-accent', 55),
  done: REST_BORDER,
  error: 'var(--color-accent-red)',
  skipped: REST_BORDER,
};
// The selected node: a stronger edge and the fringe, nothing else.
const SELECTED_BORDER = 'var(--color-border-hover)';
const SELECTED_SHADOW = 'var(--shadow-fringe)';
// A Flow Builder proposal paints the node by its change.
const PROPOSAL_BORDER = {
  added: 'var(--color-accent-green)',
  removed: 'var(--color-accent-red)',
  changed: 'var(--color-accent-amber)',
} as const;

/** Where a port sits on its side of the node, in percent of the node's height. */
function portOffset(index: number, total: number): number {
  return total === 1 ? 50 : 25 + (50 * index) / Math.max(1, total - 1);
}

function PortHandle({
  nodeId,
  port,
  position,
  index,
  total,
}: {
  nodeId: string;
  port: PortDef;
  position: Position;
  index: number;
  total: number;
}) {
  const [hovered, setHovered] = useState(false);
  const offset = portOffset(index, total);
  const isInput = position === Position.Left;
  // The connection effect (look only; all 'idle' / empty with its switch off).
  // A port that refuses the wire names itself with the SAME tooltip hover shows.
  const fx = usePortEffect(nodeId, port.id, isInput ? 'target' : 'source');
  const refusing = fx.reach === 'refused' || fx.refusedOnRelease;

  return (
    <>
      <Handle
        id={port.id}
        type={isInput ? 'target' : 'source'}
        position={position}
        className={fx.className}
        style={{
          top: `${offset}%`,
          width: HANDLE_SIZE,
          height: HANDLE_SIZE,
          background: DATA_TYPE_COLOR[port.dataType],
          border: '2px solid var(--color-app-deep)',
          // The hit port's own ring waits for the snap, like the plate's bump and the rings.
          ...(fx.hit ? ({ '--fx-delay': `${fx.hit.delayMs}ms` } as React.CSSProperties) : {}),
        }}
        onMouseEnter={() => setHovered(true)}
        onMouseLeave={() => setHovered(false)}
      >
        {fx.hit ? <PortRings key={fx.hit.id} delayMs={fx.hit.delayMs} /> : null}
        {refusing ? <PortFizz key={fx.refusedOnRelease ? 'released' : 'held'} /> : null}
      </Handle>
      {(hovered || refusing) && (
        <div
          className="absolute z-50 pointer-events-none whitespace-nowrap px-2 py-1 rounded-[7px] bg-app-deep shadow-float"
          style={{
            top: `${offset}%`,
            transform: 'translateY(-50%)',
            border: `0.5px solid ${refusing ? 'var(--color-accent-red)' : 'var(--color-border-hover)'}`,
            ...(isInput ? { right: 'calc(100% + 8px)' } : { left: 'calc(100% + 8px)' }),
          }}
        >
          <div className="flex items-center gap-1.5">
            <span className="w-1.5 h-1.5 rounded-full shrink-0" style={{ background: DATA_TYPE_COLOR[port.dataType] }} />
            <span className="text-[11px] font-medium text-text-primary">{port.label}</span>
            {port.required && (
              <span className="text-[9px] uppercase tracking-wider text-accent-red">required</span>
            )}
          </div>
          <div className="text-[9px] text-text-dim mt-0.5 pl-3">
            {DATA_TYPE_LABEL[port.dataType]} · {isInput ? 'input' : 'output'}
          </div>
        </div>
      )}
    </>
  );
}

function StatusIndicator({ status, error }: { status: FlowNodeRunStatus; error?: string }) {
  if (status === 'idle') return null;
  if (status === 'running' || status === 'paused') {
    return <Loader2 size={12} strokeWidth={2} className="animate-spin text-accent absolute top-2 right-2" />;
  }
  if (status === 'done') {
    return <span className="absolute top-2 right-2 w-2 h-2 rounded-full bg-accent-green" title="Done" />;
  }
  if (status === 'error') {
    return <AlertCircle size={12} strokeWidth={2} className="text-accent-red absolute top-2 right-2" aria-label={error} />;
  }
  return (
    <span className="absolute top-2 right-2 text-[9px] uppercase tracking-wider text-text-dim">Skipped</span>
  );
}

function MediaFrame({ children }: { children: React.ReactNode }) {
  return (
    <div className="px-2 pb-2">
      <div
        className="rounded bg-app-deep overflow-hidden flex items-center justify-center"
        style={{ height: 120, border: '0.5px solid var(--color-border)' }}
      >
        {children}
      </div>
    </div>
  );
}

/** One output port's value: an image or video from the run's asset urls, or
 *  a text clamp. Ports carry references; the urls arrive with the run. */
function OutputPreview({ spec, outputs }: { spec: NodeSpec; outputs?: Record<string, FlowPortValue> }) {
  const { assetUrls } = useRunArtifacts();
  if (!outputs) return null;
  const port = spec.outputs[0];
  const value = port ? outputs[port.id] : undefined;
  if (!value) return null;
  if (value.kind === 'artifact') {
    const url = assetUrls[value.artifactId]?.[0];
    if (!url) return null;
    if (value.artifactKind === 'video') {
      return (
        <MediaFrame>
          <video src={url} controls muted playsInline className="max-w-full max-h-full object-contain focus-visible:-outline-offset-2" />
        </MediaFrame>
      );
    }
    if (value.artifactKind === 'image-set') {
      return (
        <MediaFrame>
          <img src={url} alt={port?.label ?? 'Output'} className="max-w-full max-h-full object-contain" />
        </MediaFrame>
      );
    }
    return null;
  }
  const text = String(value.value);
  if (text.length === 0) return null;
  return (
    <div className="px-2 pb-2 text-[10px] text-text-muted line-clamp-3 break-words" title={text}>
      {text}
    </div>
  );
}

export function CustomNode({ id, data, selected }: NodeProps<FlowCanvasNodeData>) {
  const spec = useNodeSpec(data.toolId);
  const runState = useNodeRunState(id);
  // The connection effect: set for about a second after a wire lands on this node.
  const impact = useNodeImpact(id);

  if (!spec) {
    return (
      <div
        className="px-3 py-2 rounded-md bg-app-surface text-[11px] text-accent-red"
        style={{ border: '1px solid var(--color-accent-red)' }}
      >
        Unknown node: {data.toolId}
      </div>
    );
  }

  // D-r22 (2): a record-only output (the decide nodes' `p`) goes to the run record, never on the canvas.
  const drawnOutputs = drawnPorts(spec.outputs);
  const minHeight = Math.max(spec.inputs.length, drawnOutputs.length, 1) * 22 + 32;
  // W8 Stage 4: a Flow Builder proposal paints the node by its change.
  const proposal = data.proposal;
  const borderColor =
    proposal ? PROPOSAL_BORDER[proposal]
    : selected ? SELECTED_BORDER
    : STATUS_BORDER[runState.status];
  const borderWidth = proposal || selected || runState.status !== 'idle' ? '1px' : '0.5px';
  const unmet = spec.available === false ? (spec.needs ?? []) : [];

  // Two boxes of the same size. The outer one is the node as React Flow sees
  // it and holds the ports; the inner "plate" is everything drawn (surface,
  // edge, content). So the connection effect can scale the plate for its bump
  // while the ports, and the wires on them, do not move at all.
  return (
    <div
      style={{ width: 220, ...(proposal === 'removed' ? { opacity: 0.55 } : {}) }}
      data-node-proposal={proposal ?? undefined}
    >
     <div
      className={`relative rounded-[10px] bg-app-raise text-text-primary${impact ? ' flow-node--lit flow-node--bump' : ''}`}
      style={{
        minHeight,
        border: `${borderWidth} solid ${borderColor}`,
        boxShadow:
          proposal === 'added' ? `0 0 0 2px ${tint('--color-accent-green', 25)}`
          : proposal === 'changed' ? `0 0 0 2px ${tint('--color-accent-amber', 25)}`
          : selected ? SELECTED_SHADOW
          : 'none',
        ...(impact ? ({ '--fx-delay': `${impact.delayMs}ms` } as React.CSSProperties) : {}),
      }}
     >
      <div className="relative px-3 py-2">
        <div className="text-[12px] font-semibold truncate pr-5">{spec.label}</div>
        <div className="font-mono text-[10px] uppercase tracking-wider text-text-dim mt-0.5">{spec.category}</div>
        <StatusIndicator status={runState.status} error={runState.error} />
      </div>

      {unmet.length > 0 && (
        <div
          className="mx-2 mb-2 px-2 py-1 rounded-[6px] text-[10px] flex items-center gap-1 text-accent-amber"
          style={{ background: tint('--color-accent-amber', 8), border: `0.5px solid ${tint('--color-accent-amber', 35)}` }}
          data-needs-chip={unmet.join(',')}
        >
          <AlertTriangle size={10} strokeWidth={2} />
          Needs {unmet.map(needLabel).join(', ')}
        </div>
      )}

      {spec.nondeterministic && (
        <div
          className="mx-2 mb-2 px-2 py-1 rounded-[6px] text-[10px] text-accent-pink"
          style={{ background: tint('--color-accent-pink', 8), border: `0.5px solid ${tint('--color-accent-pink', 30)}` }}
          data-nondeterministic-chip
        >
          Agent step — the result varies run to run
        </div>
      )}

      {runState.status === 'running' && runState.progress && (
        // P3 part 7 (D-4): the step's latest progress line (a build's round and phase).
        <div className="px-3 pb-2 -mt-1 text-[10px] text-text-muted line-clamp-2 break-words" title={runState.progress} data-node-progress>
          {runState.progress}
        </div>
      )}

      {runState.status === 'done' && <OutputPreview spec={spec} outputs={runState.outputs} />}

      {runState.status === 'error' && runState.error && (
        <div
          className="mx-2 mb-2 px-2 py-1 rounded-[6px] text-[10px] text-accent-red"
          style={{ background: tint('--color-accent-red', 8), border: `0.5px solid ${tint('--color-accent-red', 30)}` }}
        >
          {runState.error}
        </div>
      )}

      {impact ? (
        <NodeTrace
          key={impact.id}
          hitPercent={portOffset(Math.max(0, spec.inputs.findIndex((p) => p.id === impact.targetHandle)), spec.inputs.length)}
          delayMs={impact.delayMs}
          radius={NODE_RADIUS}
        />
      ) : null}
     </div>

      {spec.inputs.map((port, i) => (
        <PortHandle key={'in-' + port.id} nodeId={id} port={port} position={Position.Left} index={i} total={spec.inputs.length} />
      ))}
      {drawnOutputs.map((port, i) => (
        <PortHandle key={'out-' + port.id} nodeId={id} port={port} position={Position.Right} index={i} total={drawnOutputs.length} />
      ))}
    </div>
  );
}
