/** The part of a job's progress the card's small label is made from. */
export interface JobProgressLabelInput {
  percent: number;
  step: number;
  totalSteps: number;
  note?: string;
}

/**
 * The small text under a job card's progress bar: the sampling step when the
 * job reports steps, otherwise the percent. Null when there is nothing to
 * count yet and the job has a note to show instead (a job that is waiting to
 * retry reports no steps, 0 percent and a note): the note alone says what is
 * going on, and "0%" above it reads like a stall.
 */
export function jobProgressLabel(progress: JobProgressLabelInput): string | null {
  if (progress.totalSteps > 0) return `Step ${progress.step}/${progress.totalSteps}`;
  if (progress.percent === 0 && progress.note) return null;
  return `${progress.percent}%`;
}
