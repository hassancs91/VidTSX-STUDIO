// The words the assistant reads for the user's feedback (list_feedback,
// view_feedback): one line per item in the list, and the full item with its
// drawing put into project pixels. Pure text, no file access.

import type {
  StudioFeedbackAnchor,
  StudioFeedbackFormat,
  StudioFeedbackItem,
  StudioFeedbackStroke,
} from '../../../../shared/types/studio-feedback';

export const FEEDBACK_LIST_CAP = 60;
const LIST_TEXT_CHARS = 160;

function tc(seconds: number): string {
  const m = Math.floor(seconds / 60);
  return `${m}:${(seconds - m * 60).toFixed(2).padStart(5, '0')}`;
}

function when(item: StudioFeedbackItem): string {
  return item.end !== undefined ? `${tc(item.time)}–${tc(item.end)}` : tc(item.time);
}

function oneLine(value: string, cap: number): string {
  const flat = value.replace(/\s+/g, ' ').trim();
  return flat.length <= cap ? flat : `${flat.slice(0, cap)}…`;
}

/** "open", "done", and what an open item waits for or has lost. */
function stateOf(item: StudioFeedbackItem): string {
  const parts: string[] = [item.status];
  if (item.card && item.status !== 'done') parts.push('your answer waits in the review card');
  if (item.cardRejected) parts.push('the user rejected the review card with your answer');
  if (item.cutOut) parts.push('its moment was cut out of the timeline');
  return parts.join(', ');
}

/** The list: open items (or all), in timeline order, one line each. */
export function formatFeedbackList(items: StudioFeedbackItem[], all: boolean): string {
  const open = items.filter((i) => i.status !== 'done').length;
  if (items.length === 0) {
    return 'The user has left no feedback on this project. They leave it on the preview: N for a note, D to draw on the frame.';
  }
  const shown = all ? items : items.filter((i) => i.status !== 'done');
  const head = `${open} open of ${items.length} feedback item${items.length === 1 ? '' : 's'}.`;
  if (shown.length === 0) return `${head} Every item is answered; pass status "all" to read them.`;
  const lines = shown.slice(0, FEEDBACK_LIST_CAP).map((item) => {
    const drawing = item.drawing ? ` [drawing: ${item.drawing.strokes.length} mark${item.drawing.strokes.length === 1 ? '' : 's'}]` : '';
    const said = item.text.trim() ? `"${oneLine(item.text, LIST_TEXT_CHARS)}"` : '(no text)';
    const reply = item.reply ? ` — reply: "${oneLine(item.reply, LIST_TEXT_CHARS)}"` : '';
    return `#${item.id} [${stateOf(item)}] ${when(item)} ${said}${drawing}${reply}`;
  });
  const more = shown.length > FEEDBACK_LIST_CAP ? `\n… ${shown.length - FEEDBACK_LIST_CAP} more not shown.` : '';
  return `${head} Times are timeline M:SS.ss. Call view_feedback(id) before acting on an item: it names the clips under it and shows the drawing.\n${lines.join('\n')}${more}`;
}

function px(point: [number, number], format: StudioFeedbackFormat): string {
  return `(${Math.round(point[0] * format.width)}, ${Math.round(point[1] * format.height)})`;
}

function bounds(pts: [number, number][], format: StudioFeedbackFormat): string {
  const xs = pts.map((p) => p[0] * format.width);
  const ys = pts.map((p) => p[1] * format.height);
  return `x ${Math.round(Math.min(...xs))}–${Math.round(Math.max(...xs))}, y ${Math.round(Math.min(...ys))}–${Math.round(Math.max(...ys))}`;
}

function strokeLine(stroke: StudioFeedbackStroke, format: StudioFeedbackFormat): string {
  const first = stroke.pts[0];
  const last = stroke.pts[stroke.pts.length - 1];
  if (!first || !last) return `- ${stroke.tool} (${stroke.color})`;
  if (stroke.tool === 'arrow') return `- arrow (${stroke.color}) from ${px(first, format)} pointing at ${px(last, format)}`;
  if (stroke.tool === 'brush') return `- freehand line (${stroke.color}) covering ${bounds(stroke.pts, format)}`;
  return `- ${stroke.tool} (${stroke.color}) around ${bounds([first, last], format)}`;
}

function anchorLine(anchor: StudioFeedbackAnchor): string {
  const name = anchor.name ? ` "${anchor.name}"` : '';
  if (anchor.shotId) {
    const frame = anchor.shotFrame !== undefined ? `, frame ${anchor.shotFrame} of the shot` : '';
    return `- shot${name} id "${anchor.shotId}" v${anchor.shotVersion ?? '?'} on ${anchor.trackId}${frame}`;
  }
  if (anchor.assetId) {
    const at = anchor.sourceTime !== undefined ? `, ${tc(anchor.sourceTime)} into the file` : '';
    return `- ${anchor.kind}${name} asset "${anchor.assetId}" on ${anchor.trackId}${at}`;
  }
  return `- ${anchor.kind}${name} clip "${anchor.clipId}" on ${anchor.trackId}`;
}

/** One item in full. `hasPicture`: the frame picture follows the text. */
export function formatFeedbackItem(item: StudioFeedbackItem, format: StudioFeedbackFormat, hasPicture: boolean): string {
  const lines = [
    `Feedback #${item.id} [${stateOf(item)}] at ${when(item)} on the timeline (frame ${item.frame})${item.end !== undefined ? ' — about the whole range' : ''}.`,
    item.text.trim() ? `The user wrote: "${item.text.trim()}"` : 'The user wrote nothing: the drawing is the message.',
  ];
  if (item.anchors && item.anchors.length > 0) {
    lines.push('Under the playhead when it was made:', ...item.anchors.map(anchorLine));
  }
  if (item.drawing) {
    lines.push(
      `Drawn on the frame (pixels of the ${format.width}×${format.height} picture, origin top-left):`,
      ...item.drawing.strokes.map((s) => strokeLine(s, format)),
      hasPicture
        ? 'The picture below is that frame with the drawing on it. Look at what the marks are on before acting.'
        : 'The frame picture is missing; go by the positions above.',
    );
  }
  if (item.cutOut) {
    lines.push('The moment this item is about is no longer on the timeline (it was cut out or its clip was removed). Its time is the place of the cut; the anchors above still name the moment inside the file.');
  }
  if (item.card && item.status !== 'done') {
    lines.push('You already answered it with a change that waits in the review card. It closes by itself when the user applies the card: do not act on it again.');
  }
  if (item.cardRejected) {
    lines.push('You answered it with a change in a review card and the user rejected that card: nothing changed and the item is open. The reply below is what you proposed. Do not propose the same change again; ask what they want instead, or try another way if the note allows one.');
  }
  if (item.reply) lines.push(`Reply so far: "${item.reply}"`);
  return lines.join('\n');
}
