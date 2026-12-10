// T86: text that becomes zero tokens crashed sherpa's native TTS (the whole app).
// The guard refuses it with a plain message before sherpa is called.
import { describe, expect, it } from 'vitest';
import { assertSayableText, EMPTY_TEXT_MESSAGE, TtsTextError, UNSAYABLE_TEXT_MESSAGE, voiceVocabulary } from './tts-text-guard';

// A slice of the VITS LJSpeech voice: ARPAbet phoneme tokens, punctuation, a lexicon.
const TOKENS = ['_ 0', '  1', '! 2', ', 3', '. 4', '? 5', 'AA1 6', 'B 7', 'D 8', 'HH 9', 'AH0 10', 'L 11', 'OW1 12'].join('\n');
const LEXICON = ['hello HH AH0 L OW1', 'bad B AA1 D', "don't D OW1 N T"].join('\r\n');
const LJS = voiceVocabulary(TOKENS, LEXICON);

function refusal(text: string, vocab = LJS): TtsTextError | null {
  try {
    assertSayableText(text, vocab);
    return null;
  } catch (err) {
    return err as TtsTextError;
  }
}

describe('voiceVocabulary', () => {
  it('a lexicon voice reads its words and punctuation, not its letter-like phonemes', () => {
    expect([...(LJS.words ?? [])]).toEqual(['hello', 'bad', "don't"]);
    expect(LJS.chars.has('.')).toBe(true);
    expect(LJS.chars.has(' ')).toBe(true);
    expect(LJS.chars.has('B')).toBe(false);
  });

  it('a voice without a lexicon reads its one-character tokens', () => {
    const v = voiceVocabulary(['a 0', 'b 1', 'ab 2', '. 3'].join('\n'));
    expect(v.words).toBeNull();
    expect([...v.chars].sort()).toEqual(['.', 'a', 'b']);
  });
});

describe('assertSayableText', () => {
  it('passes text with a known word, in any case, next to unknown ones', () => {
    expect(refusal('Hello world')).toBeNull();
    expect(refusal("DON'T go")).toBeNull();
    expect(refusal('مرحبا hello')).toBeNull();
  });

  it('passes punctuation only (it was safe on the T4: 0.6 s of audio)', () => {
    expect(refusal('...')).toBeNull();
  });

  it('refuses empty and whitespace-only text with a plain message', () => {
    for (const text of ['', '   ', '\n\t']) {
      const err = refusal(text);
      expect(err).toBeInstanceOf(TtsTextError);
      expect(err?.code).toBe('empty-text');
      expect(err?.message).toBe(EMPTY_TEXT_MESSAGE);
    }
  });

  it('refuses Arabic to the English voice, and English words it does not know', () => {
    for (const text of ['مرحبا', 'zzqx']) {
      const err = refusal(text);
      expect(err?.code).toBe('unsayable-text');
      expect(err?.message).toBe(UNSAYABLE_TEXT_MESSAGE);
    }
  });

  it('a character voice reads text with one of its characters, in either case', () => {
    const v = voiceVocabulary(['a 0', 'b 1'].join('\n'));
    expect(refusal('BA', v)).toBeNull();
    expect(refusal('مرحبا', v)?.code).toBe('unsayable-text');
  });

  it('an espeak voice (no vocabulary) refuses only empty text', () => {
    expect(refusal('مرحبا', null)).toBeNull();
    expect(refusal(' ', null)?.code).toBe('empty-text');
  });
});
