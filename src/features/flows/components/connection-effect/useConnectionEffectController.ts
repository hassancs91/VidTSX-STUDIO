// The connection effect's transient state, held by the canvas. Presentational
// only: it watches the canvas's connect callbacks and remembers, for about a
// second, which wire was just made (to light it and bump its node) or which
// port just refused one. It never changes a connection and never blocks one.

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useStoreApi, type Connection } from 'reactflow';
import { CONNECTION_EFFECT_ENABLED, FX } from './config';
import type {
  ConnectionEffectState,
  ConnectionImpact,
  ConnectionRefusal,
  ReturningWire,
  WireSnapshot,
} from './connection-effect-context';
import { usePrefersReducedMotion } from './motion';

interface Controller {
  state: ConnectionEffectState;
  /** Call with the connection the canvas is about to hand to `onConnect`. */
  noteConnect: (connection: Connection) => void;
  onConnectStart: () => void;
  onConnectEnd: () => void;
}

export function useConnectionEffectController(): Controller {
  const store = useStoreApi();
  const reduced = usePrefersReducedMotion();
  const [impact, setImpact] = useState<ConnectionImpact | null>(null);
  const [refusal, setRefusal] = useState<ConnectionRefusal | null>(null);
  const [returning, setReturning] = useState<ReturningWire | null>(null);
  const wireRef = useRef<WireSnapshot | null>(null);
  const connected = useRef(false);
  const seq = useRef(0);
  const timers = useRef<{ impact?: number; refusal?: number }>({});

  useEffect(() => {
    const held = timers.current;
    return () => {
      window.clearTimeout(held.impact);
      window.clearTimeout(held.refusal);
    };
  }, []);

  const noteConnect = useCallback(
    (connection: Connection) => {
      if (!CONNECTION_EFFECT_ENABLED || !connection.source || !connection.target) return;
      connected.current = true;
      const wire = wireRef.current;
      const release = wire && !reduced ? { x: wire.endX, y: wire.endY } : null;
      const startType = store.getState().connectionStartHandle?.type;
      const next: ConnectionImpact = {
        id: ++seq.current,
        source: connection.source,
        sourceHandle: connection.sourceHandle ?? null,
        target: connection.target,
        targetHandle: connection.targetHandle ?? null,
        release,
        movingEnd: startType === 'target' ? 'source' : 'target',
        startedAt: performance.now(),
        delayMs: release ? FX.snap : 0,
      };
      setImpact(next);
      setRefusal(null);
      window.clearTimeout(timers.current.impact);
      timers.current.impact = window.setTimeout(() => setImpact(null), next.delayMs + FX.settle);
    },
    [reduced, store],
  );

  const onConnectStart = useCallback(() => {
    connected.current = false;
    wireRef.current = null;
  }, []);

  const onConnectEnd = useCallback(() => {
    const wire = wireRef.current;
    wireRef.current = null;
    if (connected.current) {
      connected.current = false;
      return;
    }
    if (!CONNECTION_EFFECT_ENABLED) return;
    // Read before the library clears it: was the wire let go on a port that refused it?
    const { connectionStatus, connectionEndHandle } = store.getState();
    if (connectionStatus === 'invalid' && connectionEndHandle) {
      setRefusal({ id: ++seq.current, nodeId: connectionEndHandle.nodeId, handleId: connectionEndHandle.handleId ?? null });
      window.clearTimeout(timers.current.refusal);
      timers.current.refusal = window.setTimeout(() => setRefusal(null), FX.refusalHold);
    }
    if (wire && !reduced) setReturning({ id: ++seq.current, ...wire });
  }, [reduced, store]);

  const clearReturning = useCallback((id: number) => {
    setReturning((current) => (current && current.id === id ? null : current));
  }, []);

  const state = useMemo<ConnectionEffectState>(
    () => ({ impact, refusal, returning, wireRef, clearReturning }),
    [impact, refusal, returning, clearReturning],
  );

  return { state, noteConnect, onConnectStart, onConnectEnd };
}
