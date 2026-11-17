import { describe, expect, it } from 'vitest';
import type { LocalLlmModelIpc } from '@shared/ipc/types';
import type { ModelLicence } from '@shared/model-library/licence';
import { licenceSteps, profileLicences } from './licence-gate';

/**
 * The local LLM list in front of the licence gate (plan L2, B4 part e). Main
 * refuses the download of a conditional or non-commercial entry until its
 * licence id is stored, so the rows of `localLlmModelsList()` must lead the
 * gate to the right step before `localLlmModelDownload` is called.
 */
type LlmRow = Pick<LocalLlmModelIpc, 'id' | 'licence'>;

const APACHE: ModelLicence = {
  id: 'apache-2.0',
  name: 'Apache 2.0',
  level: 'permissive',
  url: 'https://example.com/apache',
};
const GEMMA: ModelLicence = {
  id: 'gemma',
  name: 'Gemma Terms of Use',
  level: 'conditional',
  url: 'https://example.com/gemma',
  note: 'Use is bound by the prohibited use policy.',
};
const QWEN_RESEARCH: ModelLicence = {
  id: 'qwen-research',
  name: 'Qwen Research License',
  level: 'non-commercial',
  url: 'https://example.com/qwen-research',
};

const rows: LlmRow[] = [
  { id: 'permissive-model', licence: APACHE },
  { id: 'gemma-small', licence: GEMMA },
  { id: 'gemma-large', licence: GEMMA },
  { id: 'qwen2.5-3b-q4km', licence: QWEN_RESEARCH },
  { id: 'no-licence' },
];

const stepsFor = (id: string, acceptedIds: string[] = []) =>
  licenceSteps(profileLicences(rows, id), acceptedIds).map((step) => [step.kind, step.licence.id]);

describe('the local LLM rows in front of the licence gate', () => {
  it('takes the rows of the list: the own licence, no companions', () => {
    expect(profileLicences(rows, 'permissive-model')).toEqual([APACHE]);
    expect(profileLicences(rows, 'gemma-small')).toEqual([GEMMA]);
    expect(profileLicences(rows, 'no-licence')).toEqual([]);
    expect(profileLicences(rows, 'not-in-the-list')).toEqual([]);
  });

  it('asks nothing for a permissive model or a row without a licence', () => {
    expect(stepsFor('permissive-model')).toEqual([]);
    expect(stepsFor('no-licence')).toEqual([]);
  });

  it('asks one click for a conditional model, once for every model under that licence', () => {
    expect(stepsFor('gemma-small')).toEqual([['acknowledge', 'gemma']]);
    expect(stepsFor('gemma-large', ['gemma'])).toEqual([]);
  });

  it('opens the dialog for the non-commercial model', () => {
    expect(stepsFor('qwen2.5-3b-q4km')).toEqual([['non-commercial-dialog', 'qwen-research']]);
    expect(stepsFor('qwen2.5-3b-q4km', ['gemma'])).toEqual([['non-commercial-dialog', 'qwen-research']]);
  });
});
