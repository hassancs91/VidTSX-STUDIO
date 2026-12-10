import { describe, expect, it } from 'vitest';
import { checkDoorPort, DEFAULT_DOOR_PORT, storedPortOrDefault } from './door-port';

describe('checkDoorPort', () => {
  it('accepts a whole number from 1024 to 65535, as a number or digits', () => {
    expect(checkDoorPort(47811)).toEqual({ ok: true, port: 47811 });
    expect(checkDoorPort('1024')).toEqual({ ok: true, port: 1024 });
    expect(checkDoorPort(65535)).toEqual({ ok: true, port: 65535 });
  });
  it.each([80, 1023, 65536, 0, -1, 4781.5, 'abc', '47 811', '', null, undefined, NaN, {}, '1e4'])('refuses %s with a plain message', (v) => {
    const r = checkDoorPort(v);
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.error).toBe('The port must be a whole number from 1024 to 65535.');
  });
  it('falls back to the default for a broken stored value', () => {
    expect(storedPortOrDefault(undefined)).toBe(DEFAULT_DOOR_PORT);
    expect(storedPortOrDefault('x')).toBe(47811);
    expect(storedPortOrDefault(50000)).toBe(50000);
  });
});
