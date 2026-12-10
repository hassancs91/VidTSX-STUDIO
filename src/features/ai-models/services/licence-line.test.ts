import { describe, expect, it } from 'vitest';
import type { ModelLicence } from '@shared/model-library/licence';
import { licenceLineView, licencesByModelId } from './licence-line';

const MIT: ModelLicence = { id: 'mit', name: 'MIT', level: 'permissive', url: 'https://example.com/mit' };
const RAIL: ModelLicence = {
  id: 'openrail-m',
  name: 'CreativeML OpenRAIL-M',
  level: 'conditional',
  url: 'https://example.com/rail',
  note: 'Lists uses that are not allowed.',
};
const NC: ModelLicence = {
  id: 'flux-dev-nc',
  name: 'FLUX.1 [dev] Non-Commercial License',
  level: 'non-commercial',
  url: 'https://example.com/nc',
  note: 'Research and personal use only.',
};

describe('licenceLineView', () => {
  it('shows nothing for a model without licence data (custom, imported)', () => {
    expect(licenceLineView(undefined)).toBeNull();
  });

  it('a permissive licence is the name and its link, no mark', () => {
    expect(licenceLineView(MIT)).toEqual({ id: 'mit', name: 'MIT', url: 'https://example.com/mit' });
  });

  it('a conditional licence carries its note and the quiet "Conditions" mark', () => {
    const view = licenceLineView(RAIL);
    expect(view?.note).toBe('Lists uses that are not allowed.');
    expect(view?.mark?.label).toBe('Conditions');
    expect(view?.mark?.tone).toBe('neutral');
    expect(view?.mark?.title).toMatch(/once/);
  });

  it('a non-commercial licence carries the "Non-commercial" mark in the warn tone', () => {
    const view = licenceLineView(NC);
    expect(view?.mark?.label).toBe('Non-commercial');
    expect(view?.mark?.tone).toBe('warn');
    expect(view?.note).toBe('Research and personal use only.');
  });

  it('drops a blank note', () => {
    expect(licenceLineView({ ...MIT, note: '   ' })).toEqual({ id: 'mit', name: 'MIT', url: 'https://example.com/mit' });
  });
});

describe('licencesByModelId', () => {
  it('maps each catalogue model that has a licence, so an installed row finds its own by id', () => {
    const map = licencesByModelId([
      { id: 'sd15', licence: RAIL },
      { id: 'flux-dev', licence: NC },
      { id: 'no-data' },
    ]);
    expect(map).toEqual({ sd15: RAIL, 'flux-dev': NC });
    expect(map['my-import']).toBeUndefined();
  });
});
