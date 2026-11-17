// The licence guard × the audio catalogue (release 2.0, L1): an audio entry states its
// second licences itself (espeak-ng's data inside a voice archive, the voice a voice is
// built on), and the guard asks for each of them.
import { beforeEach, describe, expect, it, vi } from 'vitest';

const h = vi.hoisted(() => ({ getAcceptedLicenceIds: vi.fn() }));
vi.mock('./licence-acks', () => ({ getAcceptedLicenceIds: h.getAcceptedLicenceIds }));

import { LICENCES } from '@shared/model-library/licences';
import { AUDIO_MODEL_CATALOG } from '../../audio-engine/model-registry';
import type { AudioModelDefinition } from '../../audio-engine/types';
import { assertLicencesAccepted, licenceRefusalMessage } from './licence-guard';

function entry(id: string): AudioModelDefinition {
  const model = AUDIO_MODEL_CATALOG.find((m) => m.id === id);
  if (!model) throw new Error('not in the audio catalogue: ' + id);
  return model;
}

beforeEach(() => {
  vi.clearAllMocks();
  h.getAcceptedLicenceIds.mockResolvedValue([]);
});

describe('assertLicencesAccepted — the audio catalogue', () => {
  it('lets a permissive model with no second licence through without reading the store', async () => {
    await expect(assertLicencesAccepted(entry('sherpa-stt-whisper-tiny'))).resolves.toBeUndefined();
    await expect(assertLicencesAccepted(entry('sherpa-tts-vits-ljs-en'))).resolves.toBeUndefined();
    expect(h.getAcceptedLicenceIds).not.toHaveBeenCalled();
  });

  it('refuses a permissive voice that brings espeak-ng data until that licence was accepted', async () => {
    const kokoro = entry('sherpa-tts-kokoro-en-v0-19');
    await expect(assertLicencesAccepted(kokoro)).rejects.toThrow(licenceRefusalMessage(LICENCES.gpl3EspeakNg));
    h.getAcceptedLicenceIds.mockResolvedValue([LICENCES.gpl3EspeakNg.id]);
    await expect(assertLicencesAccepted(kokoro)).resolves.toBeUndefined();
  });

  it('asks for every licence of an entry: its own first, then the second ones in order', async () => {
    const voice = entry('sherpa-tts-piper-en-libritts-medium');
    const order = [LICENCES.ccBy4, LICENCES.gpl3EspeakNg, LICENCES.lessacBlizzard2013];
    for (let i = 0; i < order.length; i += 1) {
      h.getAcceptedLicenceIds.mockResolvedValue(order.slice(0, i).map((l) => l.id));
      await expect(assertLicencesAccepted(voice)).rejects.toThrow(licenceRefusalMessage(order[i]));
    }
    h.getAcceptedLicenceIds.mockResolvedValue(order.map((l) => l.id));
    await expect(assertLicencesAccepted(voice)).resolves.toBeUndefined();
  });

  it('refuses a non-commercial model', async () => {
    await expect(assertLicencesAccepted(entry('sherpa-stt-sensevoice-zh-en-ja-ko'))).rejects.toThrow(
      licenceRefusalMessage(LICENCES.funasrModel),
    );
  });
});
