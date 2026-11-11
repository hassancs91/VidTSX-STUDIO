import { describe, expect, it } from 'vitest';
import { toJSON, toPlainText, toSRT, toVTT } from './export-transcript';
import { mapToTranscriptResult } from '../../transcription-engine/providers/map-stt-segments';
import type { SttUtterance, SttWord } from '../../transcription-engine/types';
import type { TranscriptSegment } from '@shared/ipc/types';

// AssemblyAI-shaped fixture (speaker_labels on): every utterance is one whole
// speaker turn, so a segment can run for a minute or more. Words carry their
// own times (seconds, as the provider maps them), 0.3 s each, 0.05 s apart.
const TURN_A =
  'So today we are going to talk about how the render queue works, and why it sometimes stalls. ' +
  'The first thing to know is that every job runs in its own process, which keeps the app responsive while frames are being drawn. ' +
  'When a job fails we keep the log next to the output so you can read exactly what happened, and then you can retry it from the card. ' +
  'Most of the time the problem is a missing font or an asset that moved after the project was saved.';
const TURN_B = 'Right. And what about exports that never finish? I have seen that twice this week.';

function buildTurn(text: string, speaker: string, startAt: number, pauseAfterWord = -1) {
  const words: SttWord[] = [];
  let t = startAt;
  text.split(' ').forEach((w, i) => {
    words.push({ text: w, start: t, end: t + 0.3, confidence: 0.9, speaker });
    t += 0.35;
    if (i === pauseAfterWord) t += 1.2; // a real pause mid-utterance
  });
  const utterance: SttUtterance = {
    text,
    start: words[0].start,
    end: words[words.length - 1].end,
    speaker,
  };
  return { words, utterance, end: t };
}

function fixture(): TranscriptSegment[] {
  const a = buildTurn(TURN_A, 'A', 0.5, 40);
  const b = buildTurn(TURN_B, 'B', a.end + 0.4);
  return mapToTranscriptResult({
    words: [...a.words, ...b.words],
    utterances: [a.utterance, b.utterance],
    detectSpeakers: true,
  }).segments;
}

const SRT_TIME = /(\d\d):(\d\d):(\d\d),(\d\d\d) --> (\d\d):(\d\d):(\d\d),(\d\d\d)/;
const toSec = (h: string, m: string, s: string, ms: string) => +h * 3600 + +m * 60 + +s + +ms / 1000;

interface ParsedCue { start: number; end: number; lines: string[] }

function parseSrt(srt: string): ParsedCue[] {
  return srt
    .trim()
    .split(/\n\n+/)
    .map((block) => {
      const [, timing, ...lines] = block.split('\n');
      const m = SRT_TIME.exec(timing);
      if (!m) throw new Error(`bad timing line: ${timing}`);
      return { start: toSec(m[1], m[2], m[3], m[4]), end: toSec(m[5], m[6], m[7], m[8]), lines };
    });
}

const norm = (s: string) => s.replace(/\s+/g, ' ').trim();

describe('toSRT / toVTT — long speaker utterances become subtitle-sized cues (X-T1a)', () => {
  const segments = fixture();

  it('the fixture reproduces the bug shape: one segment per speaker turn, the first over half a minute long', () => {
    expect(segments).toHaveLength(2);
    expect(segments[0].end - segments[0].start).toBeGreaterThan(30);
    expect(segments[0].words?.length).toBeGreaterThan(80);
  });

  it('caps every SRT cue at ~7 s, 2 lines and 42 characters per line', () => {
    const cues = parseSrt(toSRT(segments));
    expect(cues.length).toBeGreaterThan(10);
    for (const cue of cues) {
      expect(cue.end - cue.start).toBeLessThanOrEqual(7.001);
      expect(cue.end).toBeGreaterThanOrEqual(cue.start);
      expect(cue.lines.length).toBeGreaterThanOrEqual(1);
      expect(cue.lines.length).toBeLessThanOrEqual(2);
      for (const line of cue.lines) expect(line.length).toBeLessThanOrEqual(42);
    }
  });

  it('keeps the speaker on every cue, never mixes speakers, and loses no words', () => {
    const cues = parseSrt(toSRT(segments));
    const speakerOf = (c: ParsedCue) => /^([^:]+): /.exec(c.lines[0])?.[1];
    expect(cues.every((c) => speakerOf(c) === 'A' || speakerOf(c) === 'B')).toBe(true);
    const firstB = cues.findIndex((c) => speakerOf(c) === 'B');
    expect(firstB).toBeGreaterThan(0);
    expect(cues.slice(0, firstB).every((c) => speakerOf(c) === 'A')).toBe(true);
    expect(cues.slice(firstB).every((c) => speakerOf(c) === 'B')).toBe(true);

    const body = (c: ParsedCue) => c.lines.join(' ').replace(/^[^:]+: /, '');
    expect(norm(cues.slice(0, firstB).map(body).join(' '))).toBe(norm(TURN_A));
    expect(norm(cues.slice(firstB).map(body).join(' '))).toBe(norm(TURN_B));
  });

  it('breaks at sentence ends and pauses first', () => {
    const cues = parseSrt(toSRT(segments));
    const bodies = cues.map((c) => c.lines.join(' ').replace(/^[^:]+: /, ''));
    // Each sentence end closes its cue, so no cue holds the end of one
    // sentence plus the start of the next.
    for (const b of bodies) expect(/[.!?] \S/.test(b)).toBe(false);
    // "Right." is its own cue (sentence end), and the 1.2 s pause after word
    // 41 of turn A ends a cue there.
    expect(bodies).toContain('Right.');
    const word41 = TURN_A.split(' ')[40];
    expect(bodies.some((b) => b.endsWith(word41))).toBe(true);
  });

  it('cues follow the word times, in order', () => {
    const cues = parseSrt(toSRT(segments));
    expect(cues[0].start).toBeCloseTo(0.5, 3);
    for (let i = 1; i < cues.length; i++) expect(cues[i].start).toBeGreaterThanOrEqual(cues[i - 1].end);
    expect(cues[cues.length - 1].end).toBeCloseTo(segments[1].end, 2);
  });

  it('VTT gets the same cues with a voice tag for the speaker', () => {
    const srtCount = parseSrt(toSRT(segments)).length;
    const vtt = toVTT(segments);
    expect(vtt.startsWith('WEBVTT\n\n')).toBe(true);
    const blocks = vtt.slice('WEBVTT\n\n'.length).trim().split(/\n\n+/);
    expect(blocks).toHaveLength(srtCount);
    for (const block of blocks) {
      const [timing, first] = block.split('\n');
      expect(timing).toMatch(/^\d\d:\d\d:\d\d\.\d\d\d --> \d\d:\d\d:\d\d\.\d\d\d$/);
      expect(first).toMatch(/^<v [AB]>/);
    }
  });

  it('segments without words (and short ones) keep today\'s one-cue output', () => {
    const plain: TranscriptSegment[] = [
      { id: 0, start: 0, end: 95, text: 'A very long segment without word times stays one cue.' },
      { id: 1, start: 95, end: 98.25, text: 'Short whisper line.', words: [
        { text: 'Short', start: 95, end: 95.5 },
        { text: 'whisper', start: 95.6, end: 96.4 },
        { text: 'line.', start: 96.5, end: 98.25 },
      ] },
    ];
    expect(toSRT(plain)).toBe(
      '1\n00:00:00,000 --> 00:01:35,000\nA very long segment without word times stays one cue.\n\n' +
        '2\n00:01:35,000 --> 00:01:38,250\nShort whisper line.\n',
    );
    expect(toVTT(plain)).toBe(
      'WEBVTT\n\n00:00:00.000 --> 00:01:35.000\nA very long segment without word times stays one cue.\n\n' +
        '00:01:35.000 --> 00:01:38.250\nShort whisper line.\n',
    );
  });

  it('TXT and JSON exports are unchanged (whole segments)', () => {
    expect(toPlainText(segments)).toBe(segments.map((s) => s.text).join(' '));
    const json = JSON.parse(toJSON({ language: 'en', duration: 99, segments, text: '' })) as {
      segments: TranscriptSegment[];
    };
    expect(json.segments).toHaveLength(2);
  });
});
