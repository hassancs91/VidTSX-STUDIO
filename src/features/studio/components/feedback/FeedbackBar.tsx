// The strip above the preview: "Note" and "Draw" at rest, the drawing tools
// while drawing. It sits outside the picture on purpose: the picture of a
// drawing is taken from the picture's own box, and no control may be in it.

import { MessageSquarePlus, Pencil, Undo2 } from 'lucide-react';
import { FEEDBACK_TOOLS } from '@shared/types/studio-feedback';
import type { FeedbackSession } from '../../hooks/useFeedbackSession';
import { FEEDBACK_COLORS, FEEDBACK_SIZES } from '../../services/feedback-strokes';

const TOOL_LABELS = { brush: 'Brush (B)', arrow: 'Arrow (A)', circle: 'Circle (C)', box: 'Box (R)' } as const;
const TOOL_NAMES = { brush: 'Brush', arrow: 'Arrow', circle: 'Circle', box: 'Box' } as const;
const COLOR_NAMES = ['Red', 'Yellow', 'Green', 'Cyan', 'White'];

const button =
  'h-[22px] px-2 rounded-[6px] text-[11px] flex items-center gap-1 transition-colors disabled:opacity-40 disabled:cursor-default';
const idle = 'text-text-secondary hover:bg-app-hover hover:text-text-primary';
const chosen = 'bg-app-active text-text-primary font-semibold';

export function FeedbackBar({ feedback }: { feedback: FeedbackSession }) {
  const { draw, tool, color, size } = feedback;
  return (
    <div
      data-feedback-bar
      role="toolbar"
      aria-label="Feedback"
      className="flex items-center gap-1.5 h-[30px] px-2 shrink-0 bg-app-deep overflow-x-auto"
      style={{ borderBottom: '0.5px solid var(--color-border)' }}
    >
      {!draw ? (
        <>
          <button type="button" className={`${button} ${idle}`} title="Note on this frame (N)" onClick={() => void feedback.addNote()} data-feedback-note>
            <MessageSquarePlus size={13} strokeWidth={1.5} aria-hidden />
            Note
          </button>
          <button type="button" className={`${button} ${idle}`} title="Pause and draw on this frame (D)" onClick={() => void feedback.startDraw()} data-feedback-draw>
            <Pencil size={13} strokeWidth={1.5} aria-hidden />
            Draw
          </button>
        </>
      ) : (
        <>
          {FEEDBACK_TOOLS.map((t) => (
            <button
              key={t}
              type="button"
              title={TOOL_LABELS[t]}
              aria-pressed={tool === t}
              className={`${button} ${tool === t ? chosen : idle}`}
              onClick={() => feedback.setTool(t)}
              data-feedback-tool={t}
            >
              {TOOL_NAMES[t]}
            </button>
          ))}
          <span className="w-px h-[16px] bg-[var(--color-border)]" aria-hidden />
          {FEEDBACK_COLORS.map((c, i) => (
            <button
              key={c}
              type="button"
              title={COLOR_NAMES[i]}
              aria-label={`${COLOR_NAMES[i]} ink`}
              aria-pressed={color === c}
              className="w-[18px] h-[18px] rounded-full shrink-0"
              style={{ background: c, outline: color === c ? '2px solid var(--color-accent)' : '1px solid var(--color-border-hover)', outlineOffset: 1 }}
              onClick={() => feedback.setColor(c)}
            />
          ))}
          <span className="w-px h-[16px] bg-[var(--color-border)]" aria-hidden />
          {FEEDBACK_SIZES.map((s) => (
            <button
              key={s.label}
              type="button"
              title={`Line width ${s.label}`}
              aria-label={`Line width ${s.label}`}
              aria-pressed={size === s.w}
              className={`${button} ${size === s.w ? chosen : idle}`}
              onClick={() => feedback.setSize(s.w)}
            >
              {s.label}
            </button>
          ))}
          <span className="w-px h-[16px] bg-[var(--color-border)]" aria-hidden />
          <button type="button" className={`${button} ${idle}`} title="Take back the last mark (Ctrl+Z)" aria-label="Undo last mark" disabled={draw.strokes.length === 0} onClick={feedback.undoStroke}>
            <Undo2 size={13} strokeWidth={1.5} aria-hidden />
          </button>
          <button type="button" className={`${button} ${idle}`} disabled={draw.strokes.length === 0} onClick={feedback.clearStrokes}>
            Clear
          </button>
          <div className="flex-1" />
          <span className="text-[10px] text-text-dim whitespace-nowrap">Drawing on this frame</span>
          <button type="button" className={`${button} ${chosen}`} title="Finish the drawing (Esc)" onClick={() => void feedback.finishDraw()} data-feedback-done>
            Done
          </button>
        </>
      )}
    </div>
  );
}
