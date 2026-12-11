import type { StudioFeedbackItem } from '@shared/types/studio-feedback';
import { formatFeedbackTime } from '../../services/feedback-view';
import { secondsToPx } from '../../services/timeline-view';

interface Props {
  items: StudioFeedbackItem[];
  selectedId: number | null;
  pxPerSecond: number;
  /** Goes to the item's moment and opens it in the Feedback tab. */
  onPick: (id: number) => void;
}

const OPEN_COLOR = 'var(--color-warning, #f5a623)';
const DONE_COLOR = 'var(--color-text-dim)';

function pinLabel(item: StudioFeedbackItem): string {
  const what = item.text.trim() || (item.drawing ? 'Drawing' : 'Note');
  const state = item.status === 'done' ? ', done' : '';
  return `Feedback at ${formatFeedbackTime(item.time)}${state}: ${what}`;
}

/**
 * Feedback items on the time ruler: a pin at each item's moment and a thin bar
 * over a ranged item. Sits along the ruler's top edge (the marker diamonds own
 * the bottom) and stops its pointer events so a click does not scrub.
 */
export function FeedbackPins({ items, selectedId, pxPerSecond, onPick }: Props) {
  return (
    <>
      {items.map((item) => {
        const color = item.status === 'done' ? DONE_COLOR : OPEN_COLOR;
        const selected = item.id === selectedId;
        const label = pinLabel(item);
        return (
          <div key={item.id}>
            {item.end !== undefined && item.end > item.time && (
              <div
                data-feedback-range={item.id}
                className="absolute top-0 h-[2px] pointer-events-none"
                style={{
                  left: secondsToPx(item.time, pxPerSecond),
                  width: secondsToPx(item.end - item.time, pxPerSecond),
                  background: color,
                  opacity: 0.7,
                }}
              />
            )}
            <button
              type="button"
              data-feedback-pin={item.id}
              aria-label={label}
              aria-current={selected}
              title={label}
              className="absolute top-0 z-10 w-[11px] h-[9px] p-0 cursor-pointer focus-visible:outline focus-visible:outline-1 focus-visible:outline-[var(--color-accent-light)]"
              style={{ left: secondsToPx(item.time, pxPerSecond), transform: 'translateX(-50%)' }}
              onPointerDown={(e) => e.stopPropagation()}
              onClick={(e) => {
                e.stopPropagation();
                onPick(item.id);
              }}
            >
              <span
                aria-hidden
                className="block mx-auto"
                style={{
                  width: selected ? 9 : 7,
                  height: selected ? 9 : 7,
                  borderRadius: '0 0 50% 50%',
                  background: color,
                }}
              />
            </button>
          </div>
        );
      })}
    </>
  );
}
