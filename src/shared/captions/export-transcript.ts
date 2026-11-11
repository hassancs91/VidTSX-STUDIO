import type { TranscriptSegment, TranscriptResult } from '@shared/ipc/types';
import { buildSubtitleCues, type SubtitleCue } from './subtitle-cues';

// Whole milliseconds first, so 38.8 s prints as 38,800 and not 38,799.
function formatTime(seconds: number, msSeparator: ',' | '.'): string {
  const totalMs = Math.max(0, Math.round(seconds * 1000));
  const h = Math.floor(totalMs / 3_600_000);
  const m = Math.floor((totalMs % 3_600_000) / 60_000);
  const s = Math.floor((totalMs % 60_000) / 1000);
  const ms = totalMs % 1000;

  return `${h.toString().padStart(2, '0')}:${m.toString().padStart(2, '0')}:${s.toString().padStart(2, '0')}${msSeparator}${ms.toString().padStart(3, '0')}`;
}

// SRT has no speaker syntax: the label leads the first line ("A: …"), the
// same convention as the plain-text export.
function srtText(cue: SubtitleCue): string {
  const [first, ...rest] = cue.lines;
  return [cue.speaker ? `${cue.speaker}: ${first}` : first, ...rest].join('\n');
}

// WebVTT names the speaker with a voice span on the first line.
function vttText(cue: SubtitleCue): string {
  const [first, ...rest] = cue.lines;
  return [cue.speaker ? `<v ${cue.speaker}>${first}` : first, ...rest].join('\n');
}

export function toSRT(segments: TranscriptSegment[]): string {
  return buildSubtitleCues(segments)
    .map((cue, index) => {
      const startTime = formatTime(cue.start, ',');
      const endTime = formatTime(cue.end, ',');
      return `${index + 1}\n${startTime} --> ${endTime}\n${srtText(cue)}\n`;
    })
    .join('\n');
}

export function toVTT(segments: TranscriptSegment[]): string {
  const header = 'WEBVTT\n\n';
  const cues = buildSubtitleCues(segments)
    .map((cue) => {
      const startTime = formatTime(cue.start, '.');
      const endTime = formatTime(cue.end, '.');
      return `${startTime} --> ${endTime}\n${vttText(cue)}\n`;
    })
    .join('\n');

  return header + cues;
}

export function toPlainText(segments: TranscriptSegment[]): string {
  return segments.map((seg) => seg.text).join(' ');
}

export function toJSON(result: TranscriptResult): string {
  return JSON.stringify(result, null, 2);
}

export function segmentsToJSON(segments: TranscriptSegment[]): string {
  return JSON.stringify({ segments }, null, 2);
}
