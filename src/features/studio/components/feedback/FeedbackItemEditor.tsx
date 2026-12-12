// The selected feedback item: its time, its text, and what can be done to it.
// The text is saved a moment after typing stops, and at once when the box
// loses focus or the item changes.

import { useEffect, useRef, useState } from 'react';
import type { StudioFeedbackItem } from '@shared/types/studio-feedback';
import type { FeedbackSession } from '../../hooks/useFeedbackSession';
import { feedbackReplyLabel } from '../../services/feedback-card';
import { formatFeedbackTime } from '../../services/feedback-view';
import { LOOK } from '../prism-look';

const SAVE_DEBOUNCE_MS = 500;

interface Props {
  item: StudioFeedbackItem;
  feedback: FeedbackSession;
  /** Where the playhead is now, in seconds (read when a button is pressed). */
  playheadSeconds: () => number;
}

export function FeedbackItemEditor({ item, feedback, playheadSeconds }: Props) {
  const { save } = feedback;
  const [text, setText] = useState(item.text);
  const pending = useRef<{ id: number; text: string; timer: ReturnType<typeof setTimeout> } | null>(null);
  const boxRef = useRef<HTMLTextAreaElement | null>(null);

  const flush = () => {
    const waiting = pending.current;
    if (!waiting) return;
    clearTimeout(waiting.timer);
    pending.current = null;
    void save({ id: waiting.id, text: waiting.text });
  };
  const flushRef = useRef(flush);
  flushRef.current = flush;

  // Another item (or this one answered from outside while nothing is typed).
  useEffect(() => {
    flushRef.current();
    setText(item.text);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [item.id]);
  // An empty note wants its words. While drawing the keys belong to the
  // drawing (tools, undo, Esc), so the box takes the cursor when it is done.
  const isDrawing = feedback.draw !== null;
  useEffect(() => {
    if (!isDrawing && item.text === '') boxRef.current?.focus();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [item.id, isDrawing]);
  useEffect(() => () => flushRef.current(), []);

  const onType = (value: string) => {
    setText(value);
    if (pending.current) clearTimeout(pending.current.timer);
    pending.current = { id: item.id, text: value, timer: setTimeout(() => flushRef.current(), SAVE_DEBOUNCE_MS) };
  };

  const isRange = item.end !== undefined && item.end > item.time;
  const small = `text-[11px] px-2 py-1 ${LOOK.btnQuiet}`;
  const fieldId = `feedback-text-${item.id}`;
  const replyLabel = feedbackReplyLabel(item);

  return (
    <div className="shrink-0 px-3 py-2.5 flex flex-col gap-2" style={{ borderBottom: '0.5px solid var(--color-border)' }} data-feedback-editor={item.id}>
      <div className="flex items-center gap-2 text-[11px]">
        <span className="font-mono text-text-primary">#{item.id}</span>
        <span className="font-mono tabular-nums text-text-secondary">
          {formatFeedbackTime(item.time)}
          {isRange ? ` to ${formatFeedbackTime(item.end ?? item.time)}` : ''}
        </span>
        <span className="text-text-dim">frame {item.frame}</span>
        {item.drawing && <span className={`px-1.5 rounded-[4px] text-[10px] ${LOOK.chipLilac}`}>drawing</span>}
      </div>
      {item.cutOut && (
        <div className="text-[11px] leading-snug text-text-secondary" data-feedback-cut-out>
          This moment is no longer on the timeline. The note sits where it was cut; undo the cut and it goes back.
        </div>
      )}
      <label htmlFor={fieldId} className={`text-[10px] ${LOOK.fieldLabel}`}>
        Note
      </label>
      <textarea
        id={fieldId}
        ref={boxRef}
        dir="auto"
        value={text}
        maxLength={5000}
        onChange={(e) => onType(e.target.value)}
        onBlur={flush}
        onKeyDown={(e) => {
          if (e.key !== 'Escape') return;
          e.stopPropagation();
          e.currentTarget.blur(); // gives the keys back to the preview
        }}
        placeholder="What should change here?"
        data-feedback-text
        className={`w-full min-h-[72px] resize-y text-[12px] leading-relaxed px-2 py-1.5 ${LOOK.field}`}
      />
      <div className="flex flex-wrap gap-1.5">
        <button type="button" className={small} onClick={() => void feedback.startDrawOn(item.id)}>
          {item.drawing ? 'Edit drawing' : 'Draw'}
        </button>
        {isRange ? (
          <button type="button" className={small} onClick={() => void feedback.setEnd(item.id, null)}>
            One moment
          </button>
        ) : (
          <button
            type="button"
            className={small}
            title="Make this note cover from its frame to the playhead"
            onClick={() => void feedback.setEnd(item.id, playheadSeconds())}
          >
            End at playhead
          </button>
        )}
        <button
          type="button"
          className={small}
          onClick={() => void save({ id: item.id, status: item.status === 'done' ? 'open' : 'done' })}
        >
          {item.status === 'done' ? 'Reopen' : 'Mark done'}
        </button>
        <div className="flex-1" />
        <button
          type="button"
          className="text-[11px] px-2 py-1 rounded-[8px] text-accent-red hover:bg-app-hover"
          onClick={() => void feedback.removeItem(item.id)}
          data-feedback-delete
        >
          Delete
        </button>
      </div>
      {replyLabel && (
        <div
          className={`text-[11px] leading-snug ${item.cardRejected ? 'text-text-dim' : 'text-accent-green'}`}
          dir="auto"
          data-feedback-reply
          data-feedback-state={item.status === 'done' ? 'done' : item.card ? 'waiting' : item.cardRejected ? 'rejected' : 'open'}
        >
          {replyLabel}
          {item.reply ? `: ${item.reply}` : ''}
        </div>
      )}
    </div>
  );
}
