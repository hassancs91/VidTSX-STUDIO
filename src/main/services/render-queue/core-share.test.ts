// Core sharing (T14): cores left free are the ceiling for all renders, each
// render gets the smaller of its own setting and its share.
import { describe, expect, it } from 'vitest';
import { cappedConcurrency, coreShare, ownCores, startingShare } from './core-share';

describe('startingShare (T108)', () => {
  const base = { totalCores: 8, coresFree: 2, heavyLimit: 2, forced: false };
  it('shares by the lane limit, so renders together never pass the usable cores', () => {
    expect(startingShare({ ...base, running: 1, otherShares: [] })).toBe(3);
    expect(startingShare({ ...base, running: 2, otherShares: [3] })).toBe(3);
    expect(startingShare({ ...base, heavyLimit: 1, running: 1, otherShares: [] })).toBe(6);
  });
  it('a forced render takes what the others left, all of it when they are paused for it', () => {
    expect(startingShare({ ...base, heavyLimit: 1, forced: true, running: 1, otherShares: [] })).toBe(6);
    expect(startingShare({ ...base, forced: true, running: 2, otherShares: [3] })).toBe(3);
  });
  it('never gives under 1 core, even when the others hold them all', () => {
    expect(startingShare({ ...base, heavyLimit: 1, forced: true, running: 2, otherShares: [6] })).toBe(1);
    expect(startingShare({ ...base, running: 3, otherShares: [3, 3] })).toBe(1);
  });
});

describe('coreShare', () => {
  it('splits the cores that remain between the running renders', () => {
    expect(coreShare(8, 2, 2)).toBe(3);
    expect(coreShare(8, 2, 1)).toBe(6);
    expect(coreShare(4, 2, 1)).toBe(2);
    expect(coreShare(4, 2, 2)).toBe(1);
    expect(coreShare(16, 2, 2)).toBe(7);
    expect(coreShare(16, 2, 3)).toBe(4);
  });

  it('never gives a render less than one core', () => {
    expect(coreShare(4, 3, 3)).toBe(1);
    expect(coreShare(2, 5, 1)).toBe(1);
  });
});

describe('cappedConcurrency', () => {
  it('gives an 8-core render with 2 free and two running 3 cores', () => {
    expect(cappedConcurrency('75%', 3, 8)).toBe(3);
    expect(cappedConcurrency(null, 3, 8)).toBe(3);
  });

  it('keeps a lower own setting', () => {
    expect(cappedConcurrency('25%', 3, 8)).toBe(2);
    expect(cappedConcurrency(1, 3, 8)).toBe(1);
    expect(cappedConcurrency('25%', 7, 16)).toBe(4);
  });

  it('passes the setting unchanged when no share is given', () => {
    expect(cappedConcurrency('50%', undefined, 8)).toBe('50%');
  });
});

describe('ownCores', () => {
  it('resolves settings the way Remotion does', () => {
    expect(ownCores(null, 16)).toBe(8);
    expect(ownCores(null, 4)).toBe(2);
    expect(ownCores('50%', 8)).toBe(4);
    expect(ownCores('25%', 2)).toBe(1);
    expect(ownCores(32, 8)).toBe(8);
  });
});
