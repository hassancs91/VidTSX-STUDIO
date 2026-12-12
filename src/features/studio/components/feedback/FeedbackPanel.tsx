// The Feedback tab: every note and drawing left on this project's preview,
// in time order, with the selected one open for editing. The list is the file
// `feedback/feedback.json`; whoever applies a note answers it there.

import { Check, Hourglass, Pencil, RefreshCw, Scissors, X } from 'lucide-react';
import type { FeedbackSession } from '../../hooks/useFeedbackSession';
import { waitsInCard } from '../../services/feedback-card';
import { countOpen, formatFeedbackTime } from '../../services/feedback-view';
import { LOOK } from '../prism-look';
import { FeedbackItemEditor } from './FeedbackItemEditor';

interface Props {
  feedback: FeedbackSession;
  playheadSeconds: () => number;
}

export function FeedbackPanel({ feedback, playheadSeconds }: Props) {
  const { items, status, loadError, actionError, selectedId } = feedback;
  const selected = items.find((i) => i.id === selectedId) ?? null;

  return (
    <div className="flex flex-col h-full min-h-0" data-feedback-panel data-feedback-status={status}>
      <div className="flex items-center gap-2 px-3 h-[32px] shrink-0" style={{ borderBottom: '0.5px solid var(--color-border)' }}>
        <span className={`text-[10px] ${LOOK.sectionLabel}`}>Feedback</span>
        {status === 'ready' && items.length > 0 && (
          <span className="text-[10px] text-text-dim">
            {countOpen(items)} open of {items.length}
          </span>
        )}
        <div className="flex-1" />
        <button
          type="button"
          title="Read the feedback file again"
          aria-label="Read the feedback file again"
          onClick={() => void feedback.reload()}
          className="p-1 rounded text-text-muted hover:text-text-primary"
        >
          <RefreshCw size={12} strokeWidth={1.75} aria-hidden />
        </button>
      </div>

      {actionError && (
        <div role="alert" className="px-3 py-2 text-[11px] text-accent-red shrink-0" style={{ borderBottom: '0.5px solid var(--color-border)' }}>
          {actionError}
        </div>
      )}

      {status === 'loading' ? (
        <div role="status" className="flex-1 flex items-center justify-center text-[11px] text-text-dim">
          Loading feedback…
        </div>
      ) : status === 'error' ? (
        <div role="alert" className="flex-1 flex flex-col items-center justify-center gap-2 px-4 text-center">
          <span className="text-[11px] text-accent-red leading-snug">{loadError}</span>
          <button type="button" className={`text-[11px] px-2 py-1 ${LOOK.btnQuiet}`} onClick={() => void feedback.reload()}>
            Try again
          </button>
        </div>
      ) : items.length === 0 ? (
        <div className="flex-1 flex items-center justify-center px-4 text-center text-[11px] text-text-dim leading-relaxed" data-feedback-empty>
          No feedback yet. Pause where something should change, then press N for a note or D to draw on the frame.
        </div>
      ) : (
        <>
          {selected && <FeedbackItemEditor item={selected} feedback={feedback} playheadSeconds={playheadSeconds} />}
          <ul className="flex-1 min-h-0 overflow-auto" aria-label="Feedback items">
            {items.map((item) => (
              <li key={item.id}>
                <button
                  type="button"
                  aria-current={item.id === selectedId}
                  onClick={() => feedback.select(item.id)}
                  data-feedback-row={item.id}
                  className={`w-full flex items-start gap-2 px-3 py-1.5 text-left ${
                    item.id === selectedId ? 'bg-app-active' : 'hover:bg-app-hover'
                  } ${item.status === 'done' ? 'opacity-60' : ''}`}
                >
                  <span className="shrink-0 w-[52px] font-mono tabular-nums text-[10px] leading-[16px] text-text-dim">
                    {formatFeedbackTime(item.time)}
                  </span>
                  <span className="flex-1 min-w-0 text-[11px] leading-[16px] text-text-primary line-clamp-2" dir="auto">
                    {item.text || <span className="text-text-dim">{item.drawing ? 'Drawing' : 'Empty note'}</span>}
                  </span>
                  {item.drawing && <Pencil size={11} strokeWidth={1.75} className="shrink-0 mt-[2px] text-accent-lilac" aria-label="Has a drawing" />}
                  {item.cutOut && <Scissors size={11} strokeWidth={1.75} className="shrink-0 mt-[2px] text-text-dim" aria-label="Its moment was cut out" />}
                  {waitsInCard(item) && <Hourglass size={11} strokeWidth={1.75} className="shrink-0 mt-[2px] text-accent-lilac" aria-label="Waits for the review card" />}
                  {item.cardRejected && <X size={12} strokeWidth={2} className="shrink-0 mt-[2px] text-text-dim" aria-label="Rejected in the review card" />}
                  {item.status === 'done' && <Check size={12} strokeWidth={2} className="shrink-0 mt-[2px] text-accent-green" aria-label="Done" />}
                </button>
              </li>
            ))}
          </ul>
        </>
      )}
    </div>
  );
}
