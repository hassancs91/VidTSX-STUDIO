// Which ports the door may use: a whole number from 1024 to 65535 (below 1024
// needs admin rights on most systems). Default 47811 (PLAN §11).

export const DEFAULT_DOOR_PORT = 47811;
export const MIN_DOOR_PORT = 1024;
export const MAX_DOOR_PORT = 65535;

export type PortCheck = { ok: true; port: number } | { ok: false; error: string };

const PORT_ERROR = `The port must be a whole number from ${MIN_DOOR_PORT} to ${MAX_DOOR_PORT}.`;

/** Accepts a number or a string of digits (a text field's value). */
export function checkDoorPort(value: unknown): PortCheck {
  const n = typeof value === 'string' && /^\s*\d{1,5}\s*$/.test(value) ? Number(value) : value;
  if (typeof n !== 'number' || !Number.isInteger(n) || n < MIN_DOOR_PORT || n > MAX_DOOR_PORT) {
    return { ok: false, error: PORT_ERROR };
  }
  return { ok: true, port: n };
}

/** A stored port, or the default when it is missing or broken (safe default). */
export function storedPortOrDefault(value: unknown): number {
  const check = checkDoorPort(value);
  return check.ok ? check.port : DEFAULT_DOOR_PORT;
}
