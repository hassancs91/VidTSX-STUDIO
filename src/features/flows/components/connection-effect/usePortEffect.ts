// How one port answers a wire that is being dragged (beat 1 of the connection
// effect, and the wrong-type case), plus whether it was just hit.
//
// The answer is NOT worked out here. The canvas's own `isValidConnection` (the
// one function React Flow already calls) is asked, through the library's
// store, and this hook only turns its yes / no into a look.

import { useCallback } from 'react';
import { useStore, type Connection, type HandleType, type ReactFlowState } from 'reactflow';
import { CONNECTION_EFFECT_ENABLED } from './config';
import { useConnectionEffect, type ConnectionImpact } from './connection-effect-context';

/**
 * - `idle`: no wire is being dragged, or this port is not a candidate (same
 *   node, or the same side as the wire's start).
 * - `reach`: it would accept the wire.
 * - `dim`: it would not.
 * - `armed`: the wire is within reach of it and it accepts.
 * - `refused`: the wire is within reach of it and it does not.
 */
export type PortReach = 'idle' | 'reach' | 'dim' | 'armed' | 'refused';

export interface PortEffect {
  reach: PortReach;
  /** Set while this port is the target of a connection that was just made. */
  hit: ConnectionImpact | null;
  /** True for a moment after a wire was let go on this port and refused. */
  refusedOnRelease: boolean;
  /** The class names to add to the port. Empty when the effect is off. */
  className: string;
}

const REACH_CLASS: Record<PortReach, string> = {
  idle: '',
  reach: 'flow-port--reach',
  dim: 'flow-port--dim',
  armed: 'flow-port--armed',
  refused: 'flow-port--refused',
};

export function usePortEffect(nodeId: string, handleId: string, type: HandleType): PortEffect {
  const reach = useStore(
    useCallback(
      (s: ReactFlowState): PortReach => {
        if (!CONNECTION_EFFECT_ENABLED) return 'idle';
        const start = s.connectionStartHandle;
        if (!start || start.nodeId === nodeId || start.type === type) return 'idle';
        const end = s.connectionEndHandle;
        if (end && end.nodeId === nodeId && end.type === type && (end.handleId ?? null) === handleId) {
          return s.connectionStatus === 'valid' ? 'armed' : 'refused';
        }
        const judge = s.isValidConnection;
        if (!judge) return 'reach';
        const connection: Connection =
          start.type === 'source'
            ? { source: start.nodeId, sourceHandle: start.handleId ?? null, target: nodeId, targetHandle: handleId }
            : { source: nodeId, sourceHandle: handleId, target: start.nodeId, targetHandle: start.handleId ?? null };
        return judge(connection) ? 'reach' : 'dim';
      },
      [nodeId, handleId, type],
    ),
  );

  const { impact, refusal } = useConnectionEffect();
  const hit = type === 'target' && impact !== null && impact.target === nodeId && impact.targetHandle === handleId ? impact : null;
  const refusedOnRelease = refusal !== null && refusal.nodeId === nodeId && refusal.handleId === handleId && reach === 'idle';

  const className = [REACH_CLASS[reach], hit ? 'flow-port--hit' : '', refusedOnRelease ? 'flow-port--refused' : '']
    .filter(Boolean)
    .join(' ');

  return { reach, hit, refusedOnRelease, className };
}

/** The connection that was just made INTO this node, if any (the bump and the lights). */
export function useNodeImpact(nodeId: string): ConnectionImpact | null {
  const { impact } = useConnectionEffect();
  return impact !== null && impact.target === nodeId ? impact : null;
}
