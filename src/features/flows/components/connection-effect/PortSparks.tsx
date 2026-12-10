// The two small things drawn AT a port: the rings that go out when a wire
// lands on it (beat 4), and the short red fizz when it refuses one. Both are
// children of the port's handle, absolutely placed around its centre, so the
// port itself keeps its size and position. Both end by themselves.

import { useEffect, useState, type CSSProperties } from 'react';
import { FX } from './config';
import { usePrefersReducedMotion } from './motion';

/** Three rings, split into colors, from the port outwards (about 500 ms). */
export function PortRings({ delayMs }: { delayMs: number }) {
  const style = { '--fx-delay': `${delayMs}ms` } as CSSProperties;
  return (
    <span className="flow-port-rings" style={style}>
      <span className="flow-port-ring flow-port-ring--pink" />
      <span className="flow-port-ring flow-port-ring--cyan" />
      <span className="flow-port-ring flow-port-ring--lilac" />
    </span>
  );
}

function fizzLines(): string[] {
  const lines: string[] = [];
  for (let i = 0; i < 4; i++) {
    const angle = Math.random() * Math.PI * 2;
    const r1 = 8 + Math.random() * 3;
    const x1 = Math.cos(angle) * r1;
    const y1 = Math.sin(angle) * r1;
    const x2 = x1 + (Math.random() - 0.5) * 10;
    const y2 = y1 + (Math.random() - 0.5) * 10;
    const x3 = x2 + (Math.random() - 0.5) * 8;
    const y3 = y2 + (Math.random() - 0.5) * 8;
    lines.push(`${x1.toFixed(1)},${y1.toFixed(1)} ${x2.toFixed(1)},${y2.toFixed(1)} ${x3.toFixed(1)},${y3.toFixed(1)}`);
  }
  return lines;
}

/**
 * A short red fizz around a port that refuses the wire. It redraws for about
 * 600 ms from the moment it appears and then draws nothing, however long the
 * wire is held there. Nothing at all under "reduce motion" (the port's red
 * color says it).
 */
export function PortFizz() {
  const reduced = usePrefersReducedMotion();
  const [lines, setLines] = useState<string[] | null>(() => (reduced ? null : fizzLines()));
  useEffect(() => {
    if (reduced) return;
    const startedAt = performance.now();
    const timer = window.setInterval(() => {
      if (performance.now() - startedAt >= FX.fizz) {
        window.clearInterval(timer);
        setLines(null);
        return;
      }
      setLines(fizzLines());
    }, FX.fizzRedraw);
    return () => window.clearInterval(timer);
  }, [reduced]);

  if (!lines) return null;
  return (
    <svg className="flow-port-fizz" viewBox="-20 -20 40 40">
      {lines.map((points, i) => (
        <polyline key={i} points={points} />
      ))}
    </svg>
  );
}
