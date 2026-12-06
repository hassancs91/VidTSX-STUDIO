import type { LibrarySearchResult, LibrarySearchStatus } from '@shared/types/library-search';

/**
 * What the Assets screen says about a search: the word on the chip by the search box and the
 * text of an empty grid. Pure.
 */

export interface SearchMarkerView {
  /** The word on the chip: what THIS search ran with. */
  label: 'Smart' | 'Basic';
  /** True when the mode is Smart but this search fell back to words only. */
  degraded: boolean;
}

/**
 * The chip by the search box. No chip in Basic mode (or before the status is read), except
 * while the search model is damaged (T90): then the chip reads "Basic" in the muted tone and its
 * tooltip says why and to download the model again — on a fresh start too, where the mode is
 * already Basic. In a Smart mode the chip reads "Smart" until the answer for the current search
 * says it ran words only; then it reads "Basic".
 */
export function searchMarkerView(
  status: Pick<LibrarySearchStatus, 'mode' | 'modelBroken'> | null,
  result: Pick<LibrarySearchResult, 'ran'> | null
): SearchMarkerView | null {
  if (!status) return null;
  if (status.modelBroken === true) return { label: 'Basic', degraded: true };
  if (status.mode === 'basic') return null;
  const degraded = result !== null && result.ran === 'basic';
  return { label: degraded ? 'Basic' : 'Smart', degraded };
}

export type EmptyGridMessage =
  | { kind: 'empty'; title: string }
  | { kind: 'no-match'; title: string; hint: string };

/** An empty grid: the folder has no files, or a search / filter is on and nothing matched. */
export function emptyGridMessage(filtered: boolean): EmptyGridMessage {
  if (!filtered) return { kind: 'empty', title: 'No files here yet.' };
  return { kind: 'no-match', title: 'No files match.', hint: 'Try other words or clear the filter.' };
}
