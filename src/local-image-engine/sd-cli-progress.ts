/**
 * Step progress from sd-cli output, for the image and the video runner.
 *
 * sd.cpp draws the same bar for every long loop: tensor loading (`|####| 76/242 - 2.36GB/s`) and
 * sampling or tile decode (`|====| 5/20 - 3.20s/it`). Only the second kind is progress a job card
 * should fill with, so a bare `N/M` is never enough. A line counts when it carries a step rate,
 * the word "step", or a bar with no byte rate. The last form is there for an engine build that
 * words the rate differently: the pinned build's own line can only be seen in a real generation.
 *
 * One output chunk can hold several redraws of the bar (`\r`): the last one wins.
 */
export interface SdCliStep {
  step: number;
  totalSteps: number;
  percent: number;
}

const RATED_BAR = /(\d+)\s*\/\s*(\d+)\s*-\s*[\d.]+\s*(?:s\/it|it\/s)/gi;
const STEP_WORD = /\bstep\s+(\d+)\s*\/\s*(\d+)/gi;
const PLAIN_BAR = /\|[^|\r\n]*\|\s*(\d+)\s*\/\s*(\d+)(?![^\r\n]*[KMGT]?i?B\/s)/gi;

function lastMatch(text: string, pattern: RegExp): RegExpMatchArray | null {
  let last: RegExpMatchArray | null = null;
  for (const match of text.matchAll(pattern)) last = match;
  return last;
}

export function parseSdCliStep(chunk: string): SdCliStep | null {
  const match = lastMatch(chunk, RATED_BAR) ?? lastMatch(chunk, STEP_WORD) ?? lastMatch(chunk, PLAIN_BAR);
  if (!match) return null;
  const step = Number.parseInt(match[1], 10);
  const totalSteps = Number.parseInt(match[2], 10);
  if (totalSteps <= 0 || step > totalSteps) return null;
  return { step, totalSteps, percent: Math.round((step / totalSteps) * 100) };
}
