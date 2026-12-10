// Checks the Queue screen's list and order requests before they reach the
// scheduler (T17): a page's offset and size, and a move or priority change.
// Bad input gets a plain message and changes nothing.

import type { RenderJobPriority } from '../../../shared/ipc/types';

export const DEFAULT_PAGE_SIZE = 50;
export const MAX_PAGE_SIZE = 100;
const ID_PATTERN = /^[A-Za-z0-9_-]{1,128}$/;

type Check<T> = { ok: true; value: T } | { ok: false; error: string };

const isObject = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);
const wholeIn = (v: unknown, min: number, max: number): v is number =>
  typeof v === 'number' && Number.isInteger(v) && v >= min && v <= max;

/** A page request; nothing sent means the first page at the default size. */
export function checkPageRequest(input: unknown): Check<{ offset: number; limit: number }> {
  if (input === undefined || input === null) return { ok: true, value: { offset: 0, limit: DEFAULT_PAGE_SIZE } };
  if (!isObject(input)) return { ok: false, error: 'The page request is not valid.' };
  const offset = input.offset ?? 0;
  const limit = input.limit ?? DEFAULT_PAGE_SIZE;
  if (!wholeIn(offset, 0, Number.MAX_SAFE_INTEGER)) return { ok: false, error: 'The page start must be a whole number from 0.' };
  if (!wholeIn(limit, 1, MAX_PAGE_SIZE)) return { ok: false, error: `A page holds 1 to ${MAX_PAGE_SIZE} renders.` };
  return { ok: true, value: { offset, limit } };
}

function readId(input: Record<string, unknown>): string | null {
  return typeof input.id === 'string' && ID_PATTERN.test(input.id) ? input.id : null;
}

/** A request naming one job: `{ id }` (Start now, T19; pause / resume a render, T20). */
export function checkJobRequest(input: unknown): Check<{ id: string }> {
  if (!isObject(input)) return { ok: false, error: 'The request is missing.' };
  const id = readId(input);
  return id ? { ok: true, value: { id } } : { ok: false, error: 'The job id is not valid.' };
}

export function checkMoveRequest(input: unknown): Check<{ id: string; direction: 'up' | 'down' }> {
  if (!isObject(input)) return { ok: false, error: 'The move request is missing.' };
  const id = readId(input);
  if (!id) return { ok: false, error: 'The job id is not valid.' };
  if (input.direction !== 'up' && input.direction !== 'down') return { ok: false, error: 'A render moves up or down.' };
  return { ok: true, value: { id, direction: input.direction } };
}

export function checkPriorityRequest(input: unknown): Check<{ id: string; priority: RenderJobPriority }> {
  if (!isObject(input)) return { ok: false, error: 'The priority request is missing.' };
  const id = readId(input);
  if (!id) return { ok: false, error: 'The job id is not valid.' };
  if (input.priority !== 0 && input.priority !== 1 && input.priority !== 2) {
    return { ok: false, error: 'Priority must be high, normal or low.' };
  }
  return { ok: true, value: { id, priority: input.priority } };
}
