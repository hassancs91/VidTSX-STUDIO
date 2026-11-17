// A wire on the canvas. Any wire that was not JUST connected is drawn by React
// Flow's own bezier edge, untouched. The one that was just connected gets beats
// 3 and 4 of the connection effect: its free end springs onto the port, then a
// pulse runs along it from source to target. After about a second it is an
// ordinary wire again.

import { memo, type CSSProperties } from 'react';
import { BaseEdge, BezierEdge, getBezierPath, type EdgeProps } from 'reactflow';
import { useConnectionEffect, type ConnectionImpact } from './connection-effect-context';
import { easeOutBack, useProgress } from './motion';

function isImpactOn(impact: ConnectionImpact | null, props: EdgeProps): impact is ConnectionImpact {
  return (
    impact !== null &&
    impact.source === props.source &&
    impact.target === props.target &&
    impact.sourceHandle === (props.sourceHandleId ?? null) &&
    impact.targetHandle === (props.targetHandleId ?? null)
  );
}

function IgnitedWire({ impact, ...props }: EdgeProps & { impact: ConnectionImpact }) {
  const { sourceX, sourceY, targetX, targetY, sourcePosition, targetPosition, style, markerEnd, markerStart, interactionWidth } = props;
  const progress = useProgress(impact.delayMs, impact.startedAt);
  const snapping = impact.release !== null && progress < 1;

  let sx = sourceX;
  let sy = sourceY;
  let tx = targetX;
  let ty = targetY;
  if (snapping && impact.release) {
    // The free end travels from where it was let go to its port, with a small overshoot.
    const s = easeOutBack(progress);
    if (impact.movingEnd === 'target') {
      tx = impact.release.x + (targetX - impact.release.x) * s;
      ty = impact.release.y + (targetY - impact.release.y) * s;
    } else {
      sx = impact.release.x + (sourceX - impact.release.x) * s;
      sy = impact.release.y + (sourceY - impact.release.y) * s;
    }
  }

  const [path] = getBezierPath({
    sourceX: sx,
    sourceY: sy,
    sourcePosition,
    targetX: tx,
    targetY: ty,
    targetPosition,
  });

  const base: Pick<EdgeProps, 'markerEnd' | 'markerStart' | 'interactionWidth'> & { style?: CSSProperties } = {
    ...(style ? { style } : {}),
    ...(markerEnd ? { markerEnd } : {}),
    ...(markerStart ? { markerStart } : {}),
    ...(interactionWidth !== undefined ? { interactionWidth } : {}),
  };

  return (
    <>
      <BaseEdge path={path} {...base} />
      {snapping ? null : (
        <>
          <path className="flow-wire-charge" d={path} fill="none" />
          <path className="flow-wire-pulse" d={path} fill="none" pathLength={100} />
        </>
      )}
    </>
  );
}

export const PrismWireEdge = memo(function PrismWireEdge(props: EdgeProps) {
  const { impact } = useConnectionEffect();
  if (isImpactOn(impact, props)) return <IgnitedWire {...props} impact={impact} />;
  return <BezierEdge {...props} />;
});
