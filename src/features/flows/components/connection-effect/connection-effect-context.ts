// What the pieces of the connection effect share: transient animation state
// only. Nothing here is saved, and nothing here decides what may connect.

import { createContext, useContext, type MutableRefObject } from 'react';
import type { Position } from 'reactflow';

/** The dragged wire as it was last drawn (canvas coordinates). */
export interface WireSnapshot {
  fromX: number;
  fromY: number;
  endX: number;
  endY: number;
  fromPosition: Position;
  toPosition: Position;
}

/** A connection that was just made: the wire to light and the node to bump. */
export interface ConnectionImpact {
  id: number;
  source: string;
  sourceHandle: string | null;
  target: string;
  targetHandle: string | null;
  /** Where the dragged wire's free end was on release; null = no snap (a
   *  click-to-connect, or reduced motion). */
  release: { x: number; y: number } | null;
  /** Which end of the new wire was the free one. */
  movingEnd: 'source' | 'target';
  /** `performance.now()` when the connection was made. */
  startedAt: number;
  /** How long the snap takes before the rest starts (0 when there is none). */
  delayMs: number;
}

/** A wire released on a port that refused it. */
export interface ConnectionRefusal {
  id: number;
  nodeId: string;
  handleId: string | null;
}

/** A wire that connected nothing, on its way back to its port. */
export interface ReturningWire extends WireSnapshot {
  id: number;
}

export interface ConnectionEffectState {
  impact: ConnectionImpact | null;
  refusal: ConnectionRefusal | null;
  returning: ReturningWire | null;
  /** Written by the connection line on every draw, read on release. */
  wireRef: MutableRefObject<WireSnapshot | null>;
  clearReturning: (id: number) => void;
}

const INERT: ConnectionEffectState = {
  impact: null,
  refusal: null,
  returning: null,
  wireRef: { current: null },
  clearReturning: () => undefined,
};

export const ConnectionEffectContext = createContext<ConnectionEffectState>(INERT);

export function useConnectionEffect(): ConnectionEffectState {
  return useContext(ConnectionEffectContext);
}
