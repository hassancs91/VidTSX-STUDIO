// Review T05 (worker 16, GPU machine 2026-12-06) -> fix tasks T86 and T87.
// Both found in the real app on the Vagon T4 (sherpa-onnx 1.12.35 on Electron 42):
// - T86: TTS with empty text (and Arabic text to the English VITS voice) killed the
//   whole app — main process gone, nothing in the log.
// - T87: offline Whisper STT of a 590 s file returned 140 characters: the whole file
//   goes to the recognizer in one piece, and Whisper only hears the first ~30 s.
// The sherpa objects are stand-ins here; the private fields are set through a cast.
import { describe, expect, it, vi } from 'vitest';
import { audioEngine } from './audio-engine';
import { voiceVocabulary, type VoiceVocabulary } from './tts-text-guard';

interface EngineInternals {
  ttsInstance: unknown;
  activeTtsModelId: string | null;
  ttsVocabulary: VoiceVocabulary | null;
  sttRecognizer: unknown;
  activeSttModelId: string | null;
  transcribeWithOfflineRecognizer(wave: { samples: Float32Array; sampleRate: number }): {
    text: string;
    durationSeconds: number;
    segments: { start: number; end: number; text: string }[];
  };
}
const internals = audioEngine as unknown as EngineInternals;

function fakeTts() {
  const generate = vi.fn(() => ({ samples: new Float32Array(2205), sampleRate: 22050 }));
  internals.ttsInstance = { sampleRate: 22050, generate };
  internals.activeTtsModelId = 'sherpa-tts-vits-ljs-en';
  internals.ttsVocabulary = null;
  return generate;
}

function fakeOfflineRecognizer() {
  const chunks: number[] = [];
  internals.sttRecognizer = {
    createStream: () => ({ acceptWaveform: (w: { samples: Float32Array }) => chunks.push(w.samples.length) }),
    decode: () => {},
    getResult: () => ({ text: 'words' }),
  };
  internals.activeSttModelId = 'sherpa-stt-whisper-tiny-en';
  return chunks;
}

describe('TTS input that crashes sherpa (review T05 -> T86)', () => {
  // Fixed by T86: refused before sherpa, whose native code took the app down.
  it('empty or whitespace-only text is refused with a plain error before sherpa is called', () => {
    const generate = fakeTts();
    expect(() => audioEngine.generateSpeech({ text: '' })).toThrow(/text/i);
    expect(() => audioEngine.generateSpeech({ text: '   ' })).toThrow(/text/i);
    expect(generate).not.toHaveBeenCalled();
  });

  it('Arabic text to the English lexicon voice is refused before sherpa is called', () => {
    const generate = fakeTts();
    internals.ttsVocabulary = voiceVocabulary(['. 0', 'HH 1', 'AH0 2'].join('\n'), 'hello HH AH0');
    expect(() => audioEngine.generateSpeech({ text: 'مرحبا' })).toThrow("This voice can't read this text");
    expect(generate).not.toHaveBeenCalled();
    audioEngine.generateSpeech({ text: 'hello' });
    expect(generate).toHaveBeenCalledWith(expect.objectContaining({ text: 'hello' }));
  });
});

describe('offline Whisper STT on a long file (review T05 -> T87)', () => {
  const SR = 16000;
  const twoMinutes = { samples: new Float32Array(SR * 120), sampleRate: SR };

  // Fixed by T87: Whisper hears 30 s per decode, so a long file is cut.
  it('a 120 s file reaches the recognizer in pieces of at most 30 s', () => {
    const chunks = fakeOfflineRecognizer();
    internals.transcribeWithOfflineRecognizer(twoMinutes);
    expect(chunks.length).toBeGreaterThanOrEqual(4);
    expect(Math.max(...chunks)).toBeLessThanOrEqual(SR * 30);
  });

  it('segment times from the second and later pieces carry their piece offset', () => {
    let call = 0;
    internals.sttRecognizer = {
      createStream: () => ({ acceptWaveform: () => {} }),
      decode: () => {},
      getResult: () => {
        call++;
        return { text: ` part${call}.`, tokens: [` part${call}.`], timestamps: [1] };
      },
    };
    internals.activeSttModelId = 'sherpa-stt-whisper-tiny-en';
    const result = internals.transcribeWithOfflineRecognizer(twoMinutes);
    expect(result.text).toBe('part1. part2. part3. part4. part5.'.split(' ').slice(0, call).join(' '));
    expect(result.durationSeconds).toBe(120);
    const starts = result.segments.map((seg) => seg.start);
    expect(starts[0]).toBe(1);
    for (let k = 1; k < starts.length; k++) {
      expect(starts[k]).toBeGreaterThan(starts[k - 1] + 20);
      expect(starts[k]).toBeLessThan(1 + 30 * k + 0.01);
    }
    expect(result.segments[result.segments.length - 1].end).toBeCloseTo(120, 5);
  });
});
