import { X } from 'lucide-react';
import type { NewsMessage } from '@shared/types/news-feed';
import { useNews } from '@renderer/hooks/useNews';
import { SectionRow } from './SectionRow';

/** Left-accent color per message type (the toast idiom from UI_SPEC). */
const TYPE_ACCENTS: Record<NewsMessage['type'], string> = {
  announcement: 'var(--color-accent)',
  tip: 'var(--color-accent-green)',
  promo: 'var(--color-accent-amber)',
};

/** How many messages show at once; dismissing one reveals the next. */
const VISIBLE = 3;

/**
 * The announcements feed (Phase I), moved here from the app-level card (W6).
 * Same trust rules: main validated the messages, links open externally only,
 * a dismissed id never reshows. Renders nothing when the feed is off, empty
 * or unreachable — the section simply is not there.
 */
export function AnnouncementsSection() {
  const { messages, dismiss } = useNews();
  const visible = messages.slice(0, VISIBLE);
  if (visible.length === 0) return null;

  return (
    <section data-home-section="announcements" className="min-w-0">
      <SectionRow title="Announcements" />
      <div className="flex flex-col gap-2">
        {visible.map((message) => (
          <div
            key={message.id}
            className="relative flex items-center gap-3 rounded-[12px] bg-app-surface py-[9px] pl-[15px] pr-3"
            style={{ border: '0.5px solid var(--color-border)' }}
            data-news-card={message.id}
          >
            {/* The type's color, as a short bar inside the left edge. */}
            <span
              className="absolute left-0 top-[9px] bottom-[9px] w-[2px] rounded-[3px]"
              style={{ background: TYPE_ACCENTS[message.type] }}
            />
            <div className="flex-1 min-w-0">
              <div className="text-[11px] font-semibold text-text-primary leading-snug">{message.title}</div>
              <div className="text-[10px] text-text-muted leading-snug mt-0.5">{message.body}</div>
            </div>
            {message.url && (
              <button
                type="button"
                onClick={() => void window.api.appOpenExternal({ url: message.url as string })}
                data-news-cta
                className="shrink-0 px-2.5 py-1 rounded-[7px] text-text-primary ring-1 ring-inset ring-border-hover text-[10px] font-semibold whitespace-nowrap hover:bg-app-hover transition-colors"
              >
                {message.cta ?? 'Learn more'}
              </button>
            )}
            <button
              type="button"
              onClick={() => dismiss(message.id)}
              title="Dismiss"
              data-news-dismiss
              className="shrink-0 -m-1 p-1 rounded text-text-dim hover:text-text-primary hover:bg-app-hover transition-colors"
            >
              <X size={12} strokeWidth={1.75} />
            </button>
          </div>
        ))}
      </div>
    </section>
  );
}
