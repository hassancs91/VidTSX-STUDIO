// A wire that was let go without connecting goes back to its port (about
// 220 ms), then this draws nothing. It sits in the canvas's own viewport layer,
// so it pans and zooms with the graph.

import { useEffect, useState } from 'react';
import { EdgeLabelRenderer, getBezierPath } from 'reactflow';
import { FX } from './config';
import { useConnectionEffect, type ReturningWire } from './connection-effect-context';
import { useProgress } from './motion';

function GoingHome({ wire, onDone }: { wire: ReturningWire; onDone: () => void }) {
  // Taken once, when this wire begins its way back (the element is keyed by wire id).
  const [startedAt] = useState(() => performance.now());
  const progress = useProgress(FX.goHome, startedAt);
  useEffect(() => {
    if (progress >= 1) onDone();
  }, [progress, onDone]);
  if (progress >= 1) return null;

  const s = progress * progress * progress;
  const [path] = getBezierPath({
    sourceX: wire.fromX,
    sourceY: wire.fromY,
    sourcePosition: wire.fromPosition,
    targetX: wire.endX + (wire.fromX - wire.endX) * s,
    targetY: wire.endY + (wire.fromY - wire.endY) * s,
    targetPosition: wire.toPosition,
  });
  return (
    <svg className="flow-fx-overlay">
      <path className="react-flow__connection-path" d={path} fill="none" style={{ opacity: 1 - s }} />
    </svg>
  );
}

/** Rendered once inside <ReactFlow>. Draws nothing unless a wire is on its way home. */
export function ConnectionEffectOverlay() {
  const { returning, clearReturning } = useConnectionEffect();
  if (!returning) return null;
  const id = returning.id;
  return (
    <EdgeLabelRenderer>
      <GoingHome key={id} wire={returning} onDone={() => clearReturning(id)} />
    </EdgeLabelRenderer>
  );
}
