// The Flows connection effect (internal/ui-v2/PRISM_RESTYLE_PLAN.md section 7): a
// look layer on React Flow. It only SHOWS what the canvas's own
// `isValidConnection` decides; it never decides what may connect.

/**
 * THE SWITCH. `false` gives back the canvas exactly as it is without the
 * effect: the library's own connection line and wire, its own 20 px connection
 * radius, `onConnect` passed straight through, and no effect classes or
 * elements on nodes and ports.
 */
export const CONNECTION_EFFECT_ENABLED = true;

/** How close (in canvas px) a dragged wire has to be for a port to answer. */
export const CONNECTION_RADIUS = 90;

/** The edge type the canvas draws wires with while the effect is on. Display
 *  only: it is never written into the flow document. */
export const WIRE_EDGE_TYPE = 'prismWire';

/** Timings in ms (from the approved demo, Prism tab). */
export const FX = {
  /** The wire springs onto the port. */
  snap: 240,
  /** The pulse runs source to target. */
  ignite: 460,
  /** Longest thing after the snap (the lights around the node), plus a margin:
   *  when this is over, every effect element is removed. */
  settle: 1150,
  /** The arc between the wire and the port is redrawn this often, and only
   *  while a wire is being held near a port that accepts it. */
  arcRedraw: 45,
  /** A wire that connected nothing goes back to its port. */
  goHome: 220,
  /** The red fizz at a port that refuses the wire. */
  fizz: 600,
  fizzRedraw: 50,
  /** After a refused release, the port keeps naming what it takes this long. */
  refusalHold: 1300,
} as const;
