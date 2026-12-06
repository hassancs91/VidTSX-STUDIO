import { searchMarkerTitle } from '@shared/library-search-text';
import type { LibrarySearchResult, LibrarySearchStatus } from '@shared/types/library-search';
import { searchMarkerView } from '../services/search-feedback';

/**
 * The small "Smart" marker by the Assets search box (LIBRARY_SEARCH_DESIGN.md §8.3): shown
 * while the effective mode is not Basic (or the search model is damaged, T90); its tooltip names the mode, the vector state and a
 * words-only fallback of the last search. When the current search fell back to words only the
 * marker reads "Basic" in the muted tone. A badge per UI_SPEC (9px, 1px 5px, 4px radius).
 */
export function SmartSearchMarker({ status, result }: { status: LibrarySearchStatus | null; result: LibrarySearchResult | null }) {
  const view = searchMarkerView(status, result);
  if (!status || !view) return null;
  const tone = view.degraded ? 'border-border-hover text-text-muted' : 'border-accent/35 text-accent';
  return (
    <span
      data-library-search-marker={status.mode}
      data-library-search-degraded={view.degraded ? 'true' : undefined}
      title={searchMarkerTitle(status, result)}
      aria-label={searchMarkerTitle(status, result)}
      className={`shrink-0 px-[5px] py-[1px] rounded-[5px] border font-mono text-[9px] cursor-default select-none ${tone}`}
    >
      {view.label}
    </span>
  );
}
