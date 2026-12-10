// Who is asking for a render, carried through every await (T22). A flow run
// wraps each step in `withRenderSource`, so a render that step starts (its
// render job, or a media tool such as caption_video) lands in the queue
// labelled "Flow: <the flow's name>" without each tool knowing about flows.
// Outside such a wrapper the caller's own default applies.

import { AsyncLocalStorage } from 'async_hooks';
import type { RenderJobSource } from '../../../shared/ipc/types';

export interface RenderSource {
  source: RenderJobSource;
  /** Shown after the source: the flow's name. */
  name?: string;
  /** What inside the source the job belongs to: the flow run's id. */
  ref?: string;
}

const current = new AsyncLocalStorage<RenderSource>();

export function withRenderSource<T>(source: RenderSource, fn: () => Promise<T>): Promise<T> {
  return current.run(source, fn);
}

/** The source the running code was wrapped in, or the fallback. */
export function renderSourceOr(fallback: RenderSource): RenderSource {
  return current.getStore() ?? fallback;
}
