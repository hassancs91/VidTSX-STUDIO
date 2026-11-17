import { describe, expect, it } from 'vitest';
import type { AudioModelIpc } from '@shared/ipc/types';
import type { ModelLicence } from '@shared/model-library/licence';
import { licenceSteps, profileLicences } from './licence-gate';
import { secondLicenceViews } from './second-licences';

const MIT: ModelLicence = { id: 'mit', name: 'MIT', level: 'permissive', url: 'https://example.com/mit' };
const CC_BY: ModelLicence = {
  id: 'cc-by-4.0',
  name: 'CC BY 4.0',
  level: 'conditional',
  url: 'https://example.com/cc-by',
  note: 'Credit the voice.',
};
const LESSAC: ModelLicence = {
  id: 'blizzard-2013-lessac-research',
  name: 'Blizzard 2013 (Lessac) research licence',
  level: 'non-commercial',
  url: 'https://example.com/lessac',
};
const GPL: ModelLicence = {
  id: 'gpl-3.0-or-later',
  name: 'GPL-3.0-or-later (eSpeak NG data)',
  level: 'conditional',
  url: 'https://example.com/gpl',
};

describe('secondLicenceViews', () => {
  it('is empty for an entry with only its own licence', () => {
    expect(secondLicenceViews(MIT, undefined)).toEqual([]);
    expect(secondLicenceViews(MIT, [])).toEqual([]);
    expect(secondLicenceViews(undefined, undefined)).toEqual([]);
  });

  it('gives the second licence its name, page and level mark', () => {
    const [view, ...rest] = secondLicenceViews(MIT, [GPL]);
    expect(rest).toEqual([]);
    expect(view).toMatchObject({ id: GPL.id, name: GPL.name, url: GPL.url });
    expect(view.mark).toBeDefined();
  });

  it('leaves a permissive second licence without a mark', () => {
    expect(secondLicenceViews(CC_BY, [MIT])[0].mark).toBeUndefined();
  });

  it('shows a licence once: not the own one again, not the same second one twice', () => {
    expect(secondLicenceViews(GPL, [GPL])).toEqual([]);
    expect(secondLicenceViews(MIT, [GPL, GPL, CC_BY]).map((view) => view.id)).toEqual([GPL.id, CC_BY.id]);
  });
});

/**
 * The rows of `audioModelsList()` in front of the licence gate (plan L2, B4
 * part e): main refuses an entry until EVERY licence of it is stored, the
 * entry's own first, then the second one (eSpeak NG data of eight voices).
 */
describe('the speech and voice rows in front of the licence gate', () => {
  const rows: Array<Pick<AudioModelIpc, 'id' | 'licence' | 'companionLicences'>> = [
    { id: 'stt-plain', licence: MIT },
    { id: 'voice-mit-espeak', licence: MIT, companionLicences: [GPL] },
    { id: 'voice-cc-espeak', licence: CC_BY, companionLicences: [GPL] },
    { id: 'voice-lessac-espeak', licence: LESSAC, companionLicences: [GPL] },
  ];
  const stepsFor = (id: string, acceptedIds: string[] = []) =>
    licenceSteps(profileLicences(rows, id), acceptedIds).map((step) => [step.kind, step.licence.id]);

  it('takes the row shape: the own licence first, then the second ones', () => {
    expect(profileLicences(rows, 'stt-plain')).toEqual([MIT]);
    expect(profileLicences(rows, 'voice-cc-espeak')).toEqual([CC_BY, GPL]);
  });

  it('asks for both licences of a voice, the own one first', () => {
    expect(stepsFor('stt-plain')).toEqual([]);
    expect(stepsFor('voice-mit-espeak')).toEqual([['acknowledge', GPL.id]]);
    expect(stepsFor('voice-cc-espeak')).toEqual([
      ['acknowledge', CC_BY.id],
      ['acknowledge', GPL.id],
    ]);
    expect(stepsFor('voice-lessac-espeak')).toEqual([
      ['non-commercial-dialog', LESSAC.id],
      ['acknowledge', GPL.id],
    ]);
  });

  it('asks the second licence once for every voice that brings it', () => {
    expect(stepsFor('voice-mit-espeak', [GPL.id])).toEqual([]);
    expect(stepsFor('voice-cc-espeak', [GPL.id])).toEqual([['acknowledge', CC_BY.id]]);
  });
});
