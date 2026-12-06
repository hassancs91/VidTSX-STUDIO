// Review T05 (worker 16, GPU machine 2026-12-06) -> fix tasks T86 and T87.
// Both found in the real app on the Vagon T4 (sherpa-onnx 1.12.35 on Electron 42):
// - T86: TTS with empty text (and Arabic text to the English VITS voice) killed the
//   whole app — main process gone, nothing in the log.
// - T87: offline Whisper STT of a 590 s file returned 140 characters: the whole file
//   goes to the recognizer in one piece, and Whisper only hears the first ~30 s.
// The sherpa objects are stand-ins here; the private fields are set through a cast.
import { describe, expect, it, vi } from 'vitest';
import { audioEngine } from './audio-engine';

interface EngineInternals {
  ttsInstance: unknown;
  activeTtsModelId: string | null;
  sttRecognizer: unknown;
  activeSttModelId: string | null;
  transcribeWithOfflineRecognizer(wave: { samples: Float32Array; sampleRate: number }): { text: string };
}
const internals = audioEngine as unknown as EngineInternals;

function fakeTts() {
  const generate = vi.fn(() => ({ samples: new Float32Array(2205), sampleRate: 22050 }));
  internals.ttsInstance = { sampleRate: 22050, generate };
  internals.activeTtsModelId = 'sherpa-tts-vits-ljs-en';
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
  // Expected failure until T86: empty text reaches sherpa, whose native code takes the app down.
  it.fails('empty or whitespace-only text is refused with a plain error before sherpa is called', () => {
    const generate = fakeTts();
    expect(() => audioEngine.generateSpeech({ text: '' })).toThrow(/text/i);
    expect(() => audioEngine.generateSpeech({ text: '   ' })).toThrow(/text/i);
    expect(generate).not.toHaveBeenCalled();
  });

  it('today empty text is handed to sherpa (the failure is for the right reason)', () => {
    const generate = fakeTts();
    audioEngine.generateSpeech({ text: '' });
    expect(generate).toHaveBeenCalledWith(expect.objectContaining({ text: '' }));
  });
});

describe('offline Whisper STT on a long file (review T05 -> T87)', () => {
  const SR = 16000;
  const twoMinutes = { samples: new Float32Array(SR * 120), sampleRate: SR };

  // Expected failure until T87: Whisper hears 30 s per decode, so a long file must be cut.
  it.fails('a 120 s file reaches the recognizer in pieces of at most 30 s', () => {
    const chunks = fakeOfflineRecognizer();
    internals.transcribeWithOfflineRecognizer(twoMinutes);
    expect(chunks.length).toBeGreaterThanOrEqual(4);
    expect(Math.max(...chunks)).toBeLessThanOrEqual(SR * 30);
  });

  it('today the whole 120 s goes in one piece (the failure is for the right reason)', () => {
    const chunks = fakeOfflineRecognizer();
    internals.transcribeWithOfflineRecognizer(twoMinutes);
    expect(chunks).toEqual([SR * 120]);
  });
});
