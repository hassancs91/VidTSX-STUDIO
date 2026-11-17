import { describe, expect, it } from 'vitest';
import { licenceDataProblems, licenceProblems, mayBeRecommended, needsAcceptance } from '@shared/model-library/licence';
import type { ModelLicence } from '@shared/model-library/licence';
import { LICENCES } from '@shared/model-library/licences';
import { AUDIO_MODEL_CATALOG } from './model-registry';
import type { AudioModelDefinition } from './types';

/** Every licence of an entry: its own, then what else the download brings. */
function licencesOf(m: AudioModelDefinition): ModelLicence[] {
  return [m.licence, ...(m.companionLicences ?? [])];
}

/** The catalogue has no `recommended` flag today; this reads one if it is ever added. */
function isRecommended(entry: object): boolean {
  return 'recommended' in entry && entry.recommended === true;
}

/** The voices whose archive holds espeak-ng's data folder (the engine passes it to sherpa-onnx). */
function bringsEspeakData(m: AudioModelDefinition): boolean {
  return JSON.stringify(m.sherpaConfig).includes('"dataDir":"espeak-ng-data"');
}

describe('audio catalogue: licence coverage (L1)', () => {
  it('has 28 entries, each with a complete licence', () => {
    expect(AUDIO_MODEL_CATALOG).toHaveLength(28);
    expect(AUDIO_MODEL_CATALOG.flatMap(licenceProblems)).toEqual([]);
    expect(AUDIO_MODEL_CATALOG.flatMap((m) => (m.companionLicences ?? []).flatMap(licenceDataProblems))).toEqual([]);
  });

  it('a conditional or non-commercial licence has a note and a link to its text', () => {
    const toAccept = AUDIO_MODEL_CATALOG.flatMap(licencesOf).filter(needsAcceptance);
    expect(new Set(toAccept.map((l) => l.id)).size).toBe(6);
    for (const l of toAccept) {
      expect(l.note, l.id).toBeTruthy();
      expect(l.url, l.id).toMatch(/^https:\/\//);
    }
  });

  it('each entry carries the licence its origin states (pin: update it with the catalogue)', () => {
    expect(Object.fromEntries(AUDIO_MODEL_CATALOG.map((m) => [m.id, m.licence.id]))).toEqual({
      'sherpa-stt-whisper-tiny': 'mit',
      'sherpa-stt-whisper-tiny-en': 'mit',
      'sherpa-stt-whisper-base': 'mit',
      'sherpa-stt-whisper-base-en': 'mit',
      'sherpa-stt-whisper-small': 'mit',
      'sherpa-stt-whisper-small-en': 'mit',
      'sherpa-stt-whisper-medium': 'mit',
      'sherpa-stt-whisper-medium-en': 'mit',
      'sherpa-stt-whisper-large-v3': 'mit',
      'sherpa-stt-distil-whisper-small-en': 'mit',
      'sherpa-stt-distil-whisper-medium-en': 'mit',
      'sherpa-stt-distil-whisper-large-v3': 'mit',
      'sherpa-stt-sensevoice-zh-en-ja-ko': 'funasr-model-license-1.1',
      'sherpa-stt-zipformer-streaming-en': 'apache-2.0',
      'sherpa-stt-zipformer-streaming-zh-en': 'apache-2.0',
      'sherpa-stt-paraformer-streaming-zh-en': 'apache-2.0',
      'sherpa-tts-vits-ljs-en': 'mit',
      'sherpa-tts-vits-vctk-en': 'mit',
      'sherpa-tts-vits-zh-aishell3': 'apache-2.0',
      'sherpa-tts-vits-melo-zh-en': 'mit',
      'sherpa-tts-piper-en-glados': 'mit-glados',
      'sherpa-tts-piper-en-amy-medium': 'cc-by-sa-4.0',
      'sherpa-tts-piper-en-lessac-medium': 'blizzard-2013-lessac-research',
      'sherpa-tts-piper-en-libritts-medium': 'cc-by-4.0',
      'sherpa-tts-kokoro-en-v0-19': 'apache-2.0',
      'sherpa-tts-kokoro-multi-v1-0': 'apache-2.0',
      'sherpa-tts-kokoro-multi-v1-1': 'apache-2.0',
      'sherpa-tts-kitten-nano-en': 'apache-2.0',
    });
  });

  it('the eight voices whose archive holds espeak-ng data carry the espeak-ng licence', () => {
    const withData = AUDIO_MODEL_CATALOG.filter(bringsEspeakData).map((m) => m.id);
    const carrying = AUDIO_MODEL_CATALOG.filter((m) =>
      (m.companionLicences ?? []).some((l) => l.id === LICENCES.gpl3EspeakNg.id),
    ).map((m) => m.id);
    expect(withData).toHaveLength(8);
    expect(carrying).toEqual(withData);
    expect(LICENCES.gpl3EspeakNg.level).toBe('conditional');
  });

  it('a second licence never repeats the entry own licence, and only voices have one', () => {
    for (const m of AUDIO_MODEL_CATALOG) {
      const ids = licencesOf(m).map((l) => l.id);
      expect(new Set(ids).size, m.id).toBe(ids.length);
      if (m.companionLicences) expect(m.type, m.id).toBe('tts');
    }
  });

  it('the entries behind the non-commercial dialog (pin)', () => {
    const behind = AUDIO_MODEL_CATALOG.filter((m) => licencesOf(m).some((l) => !mayBeRecommended(l))).map((m) => m.id);
    expect(behind).toEqual([
      'sherpa-stt-sensevoice-zh-en-ja-ko',
      'sherpa-tts-piper-en-lessac-medium',
      'sherpa-tts-piper-en-libritts-medium',
    ]);
  });

  it('no entry under a non-commercial licence is recommended', () => {
    const wrong = AUDIO_MODEL_CATALOG.filter((m) => isRecommended(m) && licencesOf(m).some((l) => !mayBeRecommended(l)));
    expect(wrong.map((m) => m.id)).toEqual([]);
  });

  it('nine entries ask for an acceptance before their download, nineteen for none', () => {
    const asking = AUDIO_MODEL_CATALOG.filter((m) => licencesOf(m).some(needsAcceptance));
    expect(asking).toHaveLength(9);
  });
});
