// Importing pack packages in the renderer (TRANSITION_PACKS_DESIGN.md P5,
// FILTER_PACKS_DESIGN.md P5): the double-click claim, and the signals that
// an installed set changed — one per list, so each tab re-scans its own.

import { useCallback, useEffect, useState } from 'react';
import { enqueueDropPaths } from '@shared/package-drop';
import type { PackItemType } from '@shared/studio/pack-package';
import { FILTERS_CHANGED_EVENT } from './useFilters';

/** Fired after an install; every `useTransitionList` re-scans on it. */
export const TRANSITIONS_CHANGED_EVENT = 'vidtsx:transitions-changed';

export function announceTransitionsChanged(): void {
  window.dispatchEvent(new Event(TRANSITIONS_CHANGED_EVENT));
}

export function announceFiltersChanged(): void {
  window.dispatchEvent(new Event(FILTERS_CHANGED_EVENT));
}

/** Tell the lists an install touched. */
export function announcePacksChanged(types: readonly PackItemType[]): void {
  if (types.includes('transition')) announceTransitionsChanged();
  if (types.includes('filter')) announceFiltersChanged();
}

/**
 * A double-clicked `.vidtsxpack` / `.vidtsxtransition` / `.vidtsxfilter`.
 * Main parks the path and pushes a nudge (App puts the Studio screen on); this
 * claims on mount AND on the nudge, because the app can start straight into
 * any screen.
 */
export function usePendingPackPackage(): [string | null, (filePath: string | null) => void] {
  const [filePath, setFilePath] = useState<string | null>(null);
  useEffect(() => {
    const claim = async (): Promise<void> => {
      const result = await window.api.studioPackPackagePending();
      if (result.filePath) setFilePath(result.filePath);
    };
    void claim();
    return window.api.onStudioPackPackageOpenFile(() => void claim());
  }, []);
  return [filePath, setFilePath];
}

export interface PackImportQueue {
  /** The package the import dialog shows now; null when none waits. */
  current: string | null;
  /** Given paths: the Import button's pick, or packages dropped on the panel. */
  open: (filePaths: readonly string[]) => void;
  /** The dialog closed (installed or cancelled): the next package comes up. */
  close: () => void;
}

/**
 * The packages waiting for a panel's import dialog, one at a time (B-inv-8).
 * The picker and a drop both land here, so several dropped packs open the
 * same dialog once each, in drop order.
 */
export function usePackImportQueue(): PackImportQueue {
  const [queue, setQueue] = useState<string[]>([]);
  const open = useCallback((filePaths: readonly string[]) => setQueue((prev) => enqueueDropPaths(prev, filePaths)), []);
  const close = useCallback(() => setQueue((prev) => prev.slice(1)), []);
  return { current: queue[0] ?? null, open, close };
}
