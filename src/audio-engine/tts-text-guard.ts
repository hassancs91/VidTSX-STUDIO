/**
 * Text-to-speech input guard (T86). sherpa-onnx's native TTS takes the whole app
 * down when the text turns into zero tokens: empty text, or text the voice has no
 * symbols for (Arabic to the English VITS voice). This checks the text before
 * sherpa sees it. Pure: the voice's files are read by the caller.
 */

import { UserError } from '../shared/errors';

/** Thrown for text a voice cannot read; `message` is plain and safe to show. */
export class TtsTextError extends UserError {
  readonly code: 'empty-text' | 'unsayable-text';

  constructor(code: TtsTextError['code'], message: string) {
    super(message);
    this.name = 'TtsTextError';
    this.code = code;
  }
}

export const EMPTY_TEXT_MESSAGE = 'There is no text to read. Type some text and try again.';
export const UNSAYABLE_TEXT_MESSAGE = "This voice can't read this text. Pick a voice for its language.";

/** What a voice can read: its lexicon words (null = no lexicon) and single symbols. */
export interface VoiceVocabulary {
  words: Set<string> | null;
  chars: Set<string>;
}

/**
 * Build a voice's vocabulary from its `tokens.txt` (lines "<symbol> <id>") and its
 * lexicon (lines "<word> <phonemes...>"). A lexicon voice reads only its words (an
 * unknown word is skipped, so text of unknown words becomes zero tokens) plus the
 * punctuation in its tokens; its letter-like tokens are phonemes ("B", "AA1"), so
 * they do not count as letters. A voice without a lexicon reads its one-character
 * tokens directly.
 */
export function voiceVocabulary(tokensText: string, lexiconText?: string): VoiceVocabulary {
  const chars = new Set<string>();
  for (const line of tokensText.split(/\r?\n/)) {
    // The symbol may itself be a space (" 3"), so split at the LAST space.
    const cut = line.lastIndexOf(' ');
    const symbol = cut > 0 ? line.slice(0, cut) : '';
    if ([...symbol].length !== 1) continue;
    if (lexiconText && /[\p{L}\p{N}]/u.test(symbol)) continue;
    chars.add(symbol);
  }
  if (!lexiconText) return { words: null, chars };
  const words = new Set<string>();
  for (const line of lexiconText.split(/\r?\n/)) {
    const word = line.trim().split(/\s+/)[0];
    if (word) words.add(word.toLowerCase());
  }
  return { words, chars };
}

/**
 * Throws a `TtsTextError` for text sherpa must not see. `vocabulary` null = the
 * voice converts any text itself (an espeak-ng voice with a data dir): only empty
 * text is refused. Otherwise the text needs one known word, or one known symbol.
 */
export function assertSayableText(text: string, vocabulary: VoiceVocabulary | null): void {
  if (text.trim().length === 0) throw new TtsTextError('empty-text', EMPTY_TEXT_MESSAGE);
  if (!vocabulary) return;
  const { words, chars } = vocabulary;
  if (words) {
    for (const word of text.toLowerCase().split(/[^\p{L}\p{N}'-]+/u)) {
      if (word && (words.has(word) || words.has(word.replace(/^'+|'+$/g, '')))) return;
    }
  }
  for (const ch of text) {
    if (/\s/.test(ch)) continue;
    if (chars.has(ch) || (!words && chars.has(ch.toLowerCase()))) return;
  }
  throw new TtsTextError('unsayable-text', UNSAYABLE_TEXT_MESSAGE);
}
