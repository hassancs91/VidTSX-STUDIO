// Exact cuts: ranges the USER named (a feedback note over a range, seconds
// said in chat), removed as given. No transcript, no snapping to speech: it
// works on silent footage and finished renders too. They land in the same
// review card as every other cut. Pure logic.

import type { StudioProposal, StudioProposalItem } from '../../../shared/types/studio';

const MIN_SPAN_SECONDS = 0.02;
const round = (seconds: number) => Math.round(seconds * 1000) / 1000;

export interface ExactSpan {
  /** Source seconds. */
  start: number;
  end: number;
  note?: string;
}

export interface ExactSpansResult {
  spans: ExactSpan[];
  removedSeconds: number;
  /** What was changed on the way: dropped, shortened or joined ranges. */
  notes: string[];
}

/** Order the ranges, keep them inside the file and join the ones that overlap. */
export function tidyExactSpans(input: readonly ExactSpan[], duration?: number): ExactSpansResult {
  const notes: string[] = [];
  const spans: ExactSpan[] = [];
  for (const raw of [...input].sort((a, b) => a.start - b.start)) {
    const start = round(Math.max(0, raw.start));
    const end = round(duration !== undefined ? Math.min(raw.end, duration) : raw.end);
    const label = `${raw.start.toFixed(2)}–${raw.end.toFixed(2)} s`;
    if (!(end - start >= MIN_SPAN_SECONDS)) {
      notes.push(`${label} dropped: empty or outside the file`);
      continue;
    }
    if (end < round(raw.end)) notes.push(`${label} ends with the file at ${end.toFixed(2)} s`);
    const last = spans[spans.length - 1];
    if (last && start <= last.end) {
      last.end = Math.max(last.end, end);
      last.note = [last.note, raw.note].filter(Boolean).join('; ');
      notes.push(`${label} joined with the range before it`);
      continue;
    }
    spans.push({ start, end, ...(raw.note ? { note: raw.note } : {}) });
  }
  return { spans, removedSeconds: spans.reduce((sum, s) => sum + (s.end - s.start), 0), notes };
}

export interface ExactProposalInput extends ExactSpansResult {
  assetId: string;
  summary: string;
  createdAt?: string;
}

/** The review card: every range starts accepted, because the user named it. */
export function buildExactProposal(input: ExactProposalInput): StudioProposal {
  const items: StudioProposalItem[] = input.spans.map((span, i) => ({
    id: `cut_${i}_${Math.random().toString(36).slice(2, 8)}`,
    status: 'accepted',
    assetId: input.assetId,
    sourceStart: span.start,
    sourceEnd: span.end,
    category: 'user_cut',
    ...(span.note ? { note: span.note } : {}),
  }));
  return {
    id: `prop_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`,
    kind: 'cut-plan',
    status: 'proposed',
    createdAt: input.createdAt ?? new Date().toISOString(),
    agentNote: [`Exact cut · −${input.removedSeconds.toFixed(1)} s`, input.summary, ...input.notes].join('\n'),
    items,
  };
}
