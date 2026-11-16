// The wire while it is being dragged (beats 1 to 2 of the connection effect).
//
// React Flow decides everything here: it finds the closest port within the
// connection radius, asks the canvas's `isValidConnection` about it, and hands
// this component the answer as `connectionStatus` — 'valid' (and then `toX` /
// `toY` are that port's centre), 'invalid', or null. This component only draws:
// near a port that accepts the wire, the wire bends toward it and an arc jumps
// the gap; anywhere else it is a plain wire to the pointer.

import { useEffect, useMemo, useState } from 'react';
import { getBezierPath, useReactFlow, type ConnectionLineComponentProps } from 'reactflow';
import { CONNECTION_RADIUS, FX } from './config';
import { useConnectionEffect } from './connection-effect-context';
import { usePrefersReducedMotion } from './motion';

const ARC_STEPS = 26;

interface Point {
  x: number;
  y: number;
}

/** One redraw of the arc: a phase and a little randomness per step. */
function arcSeed(): { phase: number; gain: number[] } {
  return {
    phase: performance.now() / 70,
    gain: Array.from({ length: ARC_STEPS + 1 }, () => 0.75 + Math.random() * 0.25),
  };
}

/** The arc from the wire's end to the port: a wavering beam that is pinned at both ends. */
function arcPoints(a: Point, b: Point, seed: { phase: number; gain: number[] }): { points: Point[]; nx: number; ny: number } {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const length = Math.hypot(dx, dy) || 1;
  const nx = -dy / length;
  const ny = dx / length;
  const amp = Math.min(11, length * 0.18);
  const points: Point[] = [];
  for (let i = 0; i <= ARC_STEPS; i++) {
    const s = i / ARC_STEPS;
    const off = Math.sin(s * Math.PI * 3 + seed.phase) * amp * Math.sin(s * Math.PI) * (seed.gain[i] ?? 1);
    points.push({ x: a.x + dx * s + nx * off, y: a.y + dy * s + ny * off });
  }
  return { points, nx, ny };
}

function polyline(points: Point[], dx = 0, dy = 0): string {
  return points.map((p) => `${(p.x + dx).toFixed(1)},${(p.y + dy).toFixed(1)}`).join(' ');
}

export function PrismConnectionLine({ fromX, fromY, toX, toY, fromPosition, toPosition, connectionStatus }: ConnectionLineComponentProps) {
  const { screenToFlowPosition } = useReactFlow();
  const { wireRef } = useConnectionEffect();
  const reduced = usePrefersReducedMotion();
  const near = connectionStatus === 'valid';

  // Near an accepting port the library reports the PORT as the line's end, so
  // the pointer is followed here to keep the wire's free end under the hand.
  const [pointer, setPointer] = useState<Point | null>(null);
  useEffect(() => {
    const onMove = (event: MouseEvent): void => setPointer({ x: event.clientX, y: event.clientY });
    document.addEventListener('mousemove', onMove);
    return () => document.removeEventListener('mousemove', onMove);
  }, []);

  // The arc is redrawn on a timer ONLY while the wire is held near a port that
  // accepts it; the timer stops the moment it is not.
  const [tick, setTick] = useState(0);
  useEffect(() => {
    if (!near || reduced) return;
    const timer = window.setInterval(() => setTick((t) => t + 1), FX.arcRedraw);
    return () => window.clearInterval(timer);
  }, [near, reduced]);
  // eslint-disable-next-line react-hooks/exhaustive-deps -- a new seed per redraw is the point
  const seed = useMemo(arcSeed, [tick]);

  let endX = toX;
  let endY = toY;
  if (near && pointer && !reduced) {
    // The magnet: the closer the hand, the more of the gap the wire closes.
    const hand = screenToFlowPosition(pointer);
    const reach = Math.max(0, 1 - Math.hypot(toX - hand.x, toY - hand.y) / CONNECTION_RADIUS);
    const pull = reach * reach * 0.6;
    endX = hand.x + (toX - hand.x) * pull;
    endY = hand.y + (toY - hand.y) * pull;
  }

  useEffect(() => {
    wireRef.current = { fromX, fromY, endX, endY, fromPosition, toPosition };
  });

  const [path] = getBezierPath({
    sourceX: fromX,
    sourceY: fromY,
    sourcePosition: fromPosition,
    targetX: endX,
    targetY: endY,
    targetPosition: toPosition,
  });

  const gap = Math.hypot(toX - endX, toY - endY);
  const arc = near && !reduced && gap > 4 ? arcPoints({ x: endX, y: endY }, { x: toX, y: toY }, seed) : null;

  return (
    <g className={near ? 'flow-wire-drag flow-wire-drag--near' : 'flow-wire-drag'}>
      <path className="react-flow__connection-path" d={path} fill="none" />
      {arc ? (
        <g className="flow-arc">
          <polyline className="flow-arc__pink" points={polyline(arc.points, arc.nx * 1.8, arc.ny * 1.8)} />
          <polyline className="flow-arc__blue" points={polyline(arc.points, -arc.nx * 1.8, -arc.ny * 1.8)} />
          <polyline className="flow-arc__core" points={polyline(arc.points)} />
        </g>
      ) : null}
    </g>
  );
}
