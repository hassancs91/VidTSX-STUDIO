import { describe, expect, it } from 'vitest';
import { licenceProblems } from '@shared/model-library/licence';
import { EMBEDDING_MODEL_CATALOG } from './model-registry';

describe('embeddings catalogue: licence coverage (L1)', () => {
  it('every entry has a complete licence', () => {
    expect(EMBEDDING_MODEL_CATALOG.flatMap(licenceProblems)).toEqual([]);
  });

  it('every entry is permissive: nothing to accept before a download', () => {
    expect(EMBEDDING_MODEL_CATALOG.filter((m) => m.licence.level !== 'permissive').map((m) => m.id)).toEqual([]);
  });

  it('each entry carries the licence its source states (pin: update it with the catalogue)', () => {
    expect(Object.fromEntries(EMBEDDING_MODEL_CATALOG.map((m) => [m.id, m.licence.id]))).toEqual({
      'all-MiniLM-L6-v2': 'apache-2.0',
      'bge-small-en-v1.5': 'mit',
      'gte-small': 'mit',
      'multilingual-e5-small': 'mit',
      'bge-base-en-v1.5': 'mit',
      'nomic-embed-text-v1.5': 'apache-2.0',
      'multilingual-e5-base': 'mit',
      'bge-m3': 'mit',
    });
  });
});
