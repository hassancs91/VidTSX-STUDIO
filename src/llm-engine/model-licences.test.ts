import { describe, expect, it } from 'vitest';
import { licenceProblems, mayBeRecommended, needsAcceptance } from '@shared/model-library/licence';
import type { LicenceLevel } from '@shared/model-library/licence';
import { LLM_MODEL_CATALOG } from './model-registry';

function idsAt(level: LicenceLevel): string[] {
  return LLM_MODEL_CATALOG.filter((m) => m.licence.level === level).map((m) => m.id);
}

/** The catalogue has no `recommended` flag today; this reads one if it is ever added. */
function isRecommended(entry: object): boolean {
  return 'recommended' in entry && entry.recommended === true;
}

describe('local LLM catalogue: licence coverage (L1)', () => {
  it('has 32 entries, each with a complete licence', () => {
    expect(LLM_MODEL_CATALOG).toHaveLength(32);
    expect(LLM_MODEL_CATALOG.flatMap(licenceProblems)).toEqual([]);
  });

  it('a conditional or non-commercial entry has a note and a link to the licence text', () => {
    const toAccept = LLM_MODEL_CATALOG.filter((m) => needsAcceptance(m.licence));
    expect(toAccept).toHaveLength(10);
    for (const m of toAccept) {
      expect(m.licence.note, m.id).toBeTruthy();
      expect(m.licence.url, m.id).toMatch(/^https:\/\//);
    }
  });

  it('each entry carries the licence its source states (pin: update it with the catalogue)', () => {
    expect(Object.fromEntries(LLM_MODEL_CATALOG.map((m) => [m.id, m.licence.id]))).toEqual({
      'smollm2-360m-q8': 'apache-2.0',
      'qwen2.5-0.5b-q8': 'apache-2.0',
      'qwen3.5-0.8b-q8': 'apache-2.0',
      'gemma-3-1b-q8': 'gemma',
      'llama-3.2-1b-q8': 'llama3.2',
      'qwen2.5-1.5b-q4km': 'apache-2.0',
      'qwen2.5-coder-1.5b-q4km': 'apache-2.0',
      'deepseek-r1-distill-1.5b-q4km': 'mit',
      'qwen3.5-2b-q4km': 'apache-2.0',
      'smollm2-1.7b-q4km': 'apache-2.0',
      'gemma-2-2b-q4km': 'gemma',
      'llama-3.2-3b-q4km': 'llama3.2',
      'phi-3.5-mini-q4km': 'mit',
      'phi-4-mini-q4km': 'mit',
      'gemma-3-4b-q4km': 'gemma',
      'qwen3.5-4b-q4km': 'apache-2.0',
      'qwen2.5-3b-q4km': 'qwen-research',
      'qwen2.5-7b-q4km': 'apache-2.0',
      'qwen2.5-coder-7b-q4km': 'apache-2.0',
      'deepseek-r1-distill-7b-q4km': 'mit',
      'llama-3.1-8b-q4km': 'llama3.1',
      'qwen3.5-9b-q4km': 'apache-2.0',
      'gemma-3-12b-q4km': 'gemma',
      'mistral-nemo-12b-q4km': 'apache-2.0',
      'qwen2.5-14b-q4km': 'apache-2.0',
      'deepseek-r1-distill-14b-q4km': 'mit',
      'phi-4-q4km': 'mit',
      'mistral-small-24b-q4km': 'apache-2.0',
      'gemma-3-27b-q4km': 'gemma',
      'deepseek-r1-distill-32b-q4km': 'mit',
      'qwen2.5-coder-32b-q4km': 'apache-2.0',
      'llama-3.3-70b-q4km': 'llama3.3',
    });
  });

  it('the entries that ask before a download (pin)', () => {
    expect(idsAt('non-commercial')).toEqual(['qwen2.5-3b-q4km']);
    expect(idsAt('conditional')).toEqual([
      'gemma-3-1b-q8',
      'llama-3.2-1b-q8',
      'gemma-2-2b-q4km',
      'llama-3.2-3b-q4km',
      'gemma-3-4b-q4km',
      'llama-3.1-8b-q4km',
      'gemma-3-12b-q4km',
      'gemma-3-27b-q4km',
      'llama-3.3-70b-q4km',
    ]);
    expect(idsAt('permissive')).toHaveLength(22);
  });

  it('no non-commercial entry is recommended (decision 2)', () => {
    expect(LLM_MODEL_CATALOG.filter((m) => isRecommended(m) && !mayBeRecommended(m.licence)).map((m) => m.id)).toEqual([]);
  });
});
