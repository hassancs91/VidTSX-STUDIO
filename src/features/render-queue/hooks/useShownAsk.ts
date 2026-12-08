import { useCallback, useEffect, useRef, useState } from 'react';
import type { OwnCommandAsk } from '@shared/ipc/types';
import { APPROVE_HOLD_MS, nextAskId, shownAsk } from '../services/shown-ask';

/** The ask the approval prompt shows, held by job id (T132), and whether
 *  Approve is held for a moment because the shown command just changed. */
export function useShownAsk(asks: readonly OwnCommandAsk[]) {
  const [currentId, setCurrentId] = useState<string | null>(null);
  const lastSeen = useRef<OwnCommandAsk | null>(null);
  const shown = shownAsk(asks, currentId, lastSeen.current);
  if (shown.ask && !shown.gone) lastSeen.current = shown.ask;

  // With nothing chosen yet, the first ask becomes the one held on to.
  const shownId = shown.ask?.jobId ?? null;
  useEffect(() => {
    if (currentId === null && shownId !== null) setCurrentId(shownId);
  }, [currentId, shownId]);
  // Nothing left waiting: start fresh next time.
  useEffect(() => {
    if (asks.length === 0 && currentId !== null) setCurrentId(null);
  }, [asks.length, currentId]);

  // Approve is held whenever the command on screen changes: it is live only
  // once this very ask has been on screen for APPROVE_HOLD_MS (worked out
  // during render, so no frame shows a new ask with a live Approve).
  const [readyId, setReadyId] = useState<string | null>(null);
  const liveId = shown.gone ? null : shownId;
  useEffect(() => {
    if (liveId === null) return undefined;
    const t = setTimeout(() => setReadyId(liveId), APPROVE_HOLD_MS);
    return () => clearTimeout(t);
  }, [liveId]);
  const held = liveId === null || readyId !== liveId;

  const next = useCallback(() => setCurrentId((id) => nextAskId(asks, id)), [asks]);
  const show = useCallback((id: string) => setCurrentId(id), []);

  return { ...shown, held, next, show, total: asks.length };
}
