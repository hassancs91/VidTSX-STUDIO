import { describe, expect, it } from 'vitest';
import { clampSpeed, formatSpeed, parseStoredSpeed, stepSpeed } from './preview-speed';

describe('stepSpeed', () => {
  it('walks from 1× to 2× and back in exact 0.05 steps', () => {
    const up = [1];
    while (up[up.length - 1] < 2) up.push(stepSpeed(up[up.length - 1], 1));
    expect(up).toHaveLength(21);
    expect(up.slice(0, 5)).toEqual([1, 1.05, 1.1, 1.15, 1.2]);
    const down = [2];
    while (down[down.length - 1] > 1) down.push(stepSpeed(down[down.length - 1], -1));
    expect(down).toEqual([...up].reverse());
  });

  it('stops at 2× and, coming from above, at 1×', () => {
    expect(stepSpeed(2, 1)).toBe(2);
    expect(stepSpeed(1, -1)).toBe(1);
  });

  it('goes through the quick picks under 1×', () => {
    expect([stepSpeed(0.5, 1), stepSpeed(0.75, 1), stepSpeed(1, 1)]).toEqual([0.75, 1, 1.05]);
    expect([stepSpeed(0.75, -1), stepSpeed(0.5, -1)]).toEqual([0.5, 0.5]);
  });
});

describe('clampSpeed', () => {
  it('rounds to the nearest speed on offer', () => {
    expect(clampSpeed(1.1500000001)).toBe(1.15);
    expect(clampSpeed(0.75)).toBe(0.75);
  });

  it('gives 1× for anything the preview does not offer', () => {
    for (const bad of [9, 0, -1, 0.6, NaN, Infinity, '1.5', null, undefined]) expect(clampSpeed(bad)).toBe(1);
  });
});

describe('parseStoredSpeed', () => {
  it('reads a stored speed, and 1× when it is missing or bad', () => {
    expect(parseStoredSpeed('1.35')).toBe(1.35);
    for (const bad of [null, '', 'abc', '9', '0']) expect(parseStoredSpeed(bad)).toBe(1);
  });
});

it('formatSpeed shows two decimals from 1× up', () => {
  expect([0.5, 0.75, 1, 1.15, 1.5, 2].map(formatSpeed)).toEqual(['0.5×', '0.75×', '1.00×', '1.15×', '1.50×', '2.00×']);
});
