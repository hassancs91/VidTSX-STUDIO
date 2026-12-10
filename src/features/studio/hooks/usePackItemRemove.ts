// One installed transition or filter removed from its panel (B-inv-9): the
// confirm that waits, the call, and what its answer shows. The rules (who
// shows a Remove, the count, the wording, the answer codes) are pure, in
// services/pack-item-remove.ts.

import { useCallback, useEffect, useMemo, useState } from 'react';
import { useToast } from '@renderer/contexts/ToastContext';
import type { StudioPackItemRemoveResponse } from '@shared/ipc/types';
import type { PackItemType } from '@shared/studio/pack-package';
import {
  countPackItemUses,
  packItemRemoveConfirm,
  packItemRemoveOutcome,
  type PackItemRemoveConfirm,
  type PackItemRemoveRow,
  type PackUseTimeline,
} from '../services/pack-item-remove';
import { announcePacksChanged } from './usePackImport';

export interface PackItemRemoveControl {
  /** The confirm on screen; null when none waits. */
  pending: { row: PackItemRemoveRow; confirm: PackItemRemoveConfirm } | null;
  /** The removal is running: the confirm's buttons wait. */
  busy: boolean;
  /** A card's Remove was clicked: the confirm comes up, nothing is removed yet. */
  ask: (row: PackItemRemoveRow) => void;
  cancel: () => void;
  confirm: () => Promise<void>;
}

/**
 * @param timeline the open timeline, for the count in the confirm; null = not known.
 * @param blocked  the panel's import dialog is open: nothing is removed meanwhile.
 */
export function usePackItemRemove(
  type: PackItemType,
  timeline: PackUseTimeline | null,
  blocked: boolean,
): PackItemRemoveControl {
  const { showToast } = useToast();
  const [row, setRow] = useState<PackItemRemoveRow | null>(null);
  const [busy, setBusy] = useState(false);

  // An import that opens takes the screen: a waiting confirm is dropped.
  useEffect(() => {
    if (blocked) setRow(null);
  }, [blocked]);

  const ask = useCallback(
    (next: PackItemRemoveRow) => {
      if (!blocked) setRow({ kind: next.kind, name: next.name, packName: next.packName });
    },
    [blocked],
  );

  const cancel = useCallback(() => {
    if (!busy) setRow(null);
  }, [busy]);

  const confirm = useCallback(async () => {
    if (!row || busy || blocked) return;
    setBusy(true);
    let res: StudioPackItemRemoveResponse | null = null;
    try {
      res = await window.api.studioPackItemRemove({ type, kind: row.kind });
    } catch {
      res = null;
    }
    const outcome = packItemRemoveOutcome(type, row, res);
    if (outcome.changed.length > 0) announcePacksChanged(outcome.changed);
    if (outcome.toast) showToast(outcome.toast.message, outcome.toast.type);
    setBusy(false);
    setRow(null);
  }, [row, busy, blocked, type, showToast]);

  const pending = useMemo(() => {
    if (!row || blocked) return null;
    const uses = timeline ? countPackItemUses(type, row.kind, timeline) : null;
    return { row, confirm: packItemRemoveConfirm(type, row.name, uses) };
  }, [row, blocked, timeline, type]);

  return { pending, busy, ask, cancel, confirm };
}
