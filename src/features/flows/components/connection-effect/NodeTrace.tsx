// Beat 5, second half: two short lights run around the node's border from the
// point the wire landed (about 900 ms), one cyan one way, one pink the other.
// Drawn over the node, never part of its layout; removed with the effect.

import { useLayoutEffect, useRef, useState, type CSSProperties } from 'react';

interface Props {
  /** Where on the node's left edge the wire landed, in percent of its height. */
  hitPercent: number;
  delayMs: number;
  /** The node's corner radius, so the lights follow its edge. */
  radius: number;
}

interface Box {
  width: number;
  height: number;
}

export function NodeTrace({ hitPercent, delayMs, radius }: Props) {
  const ref = useRef<SVGSVGElement>(null);
  const [box, setBox] = useState<Box | null>(null);

  // The plate's inner size, read once (client sizes: not affected by zoom or by the bump's scale).
  useLayoutEffect(() => {
    const host = ref.current?.parentElement;
    if (host) setBox({ width: host.clientWidth, height: host.clientHeight });
  }, []);

  let lights: React.ReactNode = null;
  if (box) {
    // A <rect> is drawn clockwise from its top-left corner and ends going UP
    // the left edge, so a point on the left edge sits near the end of its path.
    const { width, height } = box;
    const perimeter = 2 * (width + height) - 8 * radius + 2 * Math.PI * radius;
    // Back from the end of the path: the top-left corner's arc, then down the left edge to the hit.
    const start = perimeter - (Math.PI * radius) / 2 - Math.max(0, (box.height * hitPercent) / 100 - radius);
    const length = Math.min(70, perimeter * 0.13);
    const from = -(start - length / 2);
    const vars = (travel: number): CSSProperties =>
      ({
        '--fx-delay': `${delayMs}ms`,
        '--trace-from': `${from}px`,
        '--trace-to': `${from - travel}px`,
        strokeDasharray: `${length}px ${perimeter - length}px`,
      }) as CSSProperties;
    // On the plate's inner edge, so the 2 px light covers its border.
    const rect = { x: 0, y: 0, width, height, rx: radius, ry: radius, fill: 'none' };
    lights = (
      <>
        <rect {...rect} className="flow-node-trace__light flow-node-trace__light--cyan" style={vars(perimeter * 0.62)} />
        <rect {...rect} className="flow-node-trace__light flow-node-trace__light--pink" style={vars(-perimeter * 0.42)} />
      </>
    );
  }

  return (
    <svg ref={ref} className="flow-node-trace" {...(box ? { width: box.width, height: box.height } : {})}>
      {lights}
    </svg>
  );
}
