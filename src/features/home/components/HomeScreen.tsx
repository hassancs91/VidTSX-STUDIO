import type { CSSProperties } from 'react';
import { ErrorBanner } from '@shared/components/ErrorBanner';
import { useHomeSummary } from '../hooks/useHomeSummary';
import { HomeHeader } from './HomeHeader';
import { ContinueSection } from './ContinueSection';
import { StartTiles } from './StartTiles';
import { StatusStrip } from './StatusStrip';
import { AnnouncementsSection } from './AnnouncementsSection';

/** Prism plan §9.1: the "Home" toolbar row is dropped on this screen and the
 *  greeting is the header. Set to true to get the 40 px row back. */
const SHOW_TOOLBAR_ROW: boolean = false;

/** Prism plan §9.2: Status sits beside Announcements on a wide window and
 *  stacks on a narrow one. `auto-fit` drops the empty track, so Status takes
 *  the whole row when the feed has nothing to show. To keep both full width
 *  and stacked at every size, set the column minimum to '100%'. */
const STATUS_NEWS_COLUMN_MIN = '520px';
const STATUS_NEWS_LAYOUT: CSSProperties = {
  display: 'grid',
  gap: 16,
  alignItems: 'start',
  gridTemplateColumns: `repeat(auto-fit, minmax(min(100%, ${STATUS_NEWS_COLUMN_MIN}), 1fr))`,
};

/**
 * Home (V1 completion plan §2.6) — the default screen. Header, Continue,
 * Start, Status, Announcements, top to bottom; one IPC for the data plus the
 * feed's own; nothing spawned. Every card and tile leaves through the app's
 * navigation event, so this feature imports no other feature.
 */
export function HomeScreen() {
  const { summary, error } = useHomeSummary();

  return (
    <div className="flex flex-col h-full" data-home-screen>
      {SHOW_TOOLBAR_ROW && (
        <div
          className="flex items-center h-[40px] px-3 bg-app-surface shrink-0"
          style={{ borderBottom: '0.5px solid var(--color-border)' }}
        >
          <span className="font-display text-[13px] font-medium text-text-secondary">Home</span>
        </div>
      )}
      <div
        className="flex-1 overflow-y-auto px-[26px] pt-[22px] pb-[18px]"
        {...(summary ? { 'data-home-ready': '' } : {})}
      >
        {/* Full width: the grids are auto-fill (more columns on a wide window),
            so no cap — a capped column sat left-aligned with empty space on a
            maximized screen (Hasan, 2026-10-05). */}
        <div className="flex flex-col gap-4">
          <HomeHeader version={summary?.version ?? ''} update={summary?.update ?? null} />
          {error && <ErrorBanner message={error} />}
          <ContinueSection summary={summary} />
          <StartTiles />
          <div style={STATUS_NEWS_LAYOUT}>
            <StatusStrip status={summary?.status ?? null} />
            <AnnouncementsSection />
          </div>
        </div>
      </div>
    </div>
  );
}
