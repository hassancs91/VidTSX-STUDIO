import { describe, expect, it, vi } from 'vitest';
import type { PythonModelStatusIpc } from '@shared/ipc/types';
import type { ModelLicence } from '@shared/model-library/licence';
import { splitCatalogSections } from './catalog-sections';
import {
  LICENCE_TEXT,
  licenceSteps,
  profileLicences,
  runLicenceGate,
  sourcePageAsksFirst,
  type LicenceGateDeps,
  type LicenceStep,
} from './licence-gate';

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

const ok = (acceptedIds: string[] = []) => ({ success: true, acceptedIds });

/** Gate dependencies that answer each prompt from `answers`, in order. */
function deps(accepted: string[], answers: boolean[], over: Partial<LicenceGateDeps> = {}) {
  const stored: string[] = [];
  const asked: LicenceStep[] = [];
  const gate: LicenceGateDeps = {
    loadAccepted: vi.fn(async () => ok(accepted)),
    storeAccepted: vi.fn(async (id: string) => {
      stored.push(id);
      return ok([...accepted, ...stored]);
    }),
    ask: vi.fn(async (step: LicenceStep) => {
      asked.push(step);
      return answers.shift() ?? false;
    }),
    ...over,
  };
  return { gate, stored, asked };
}

describe('licenceSteps', () => {
  it('asks nothing for a permissive licence, a missing one, or no licence at all', () => {
    expect(licenceSteps([MIT, undefined], [])).toEqual([]);
    expect(licenceSteps([], [])).toEqual([]);
  });

  it('a conditional licence is one click: name, note, link, "I understand" and "Cancel"', () => {
    const [step, ...rest] = licenceSteps([RAIL], []);
    expect(rest).toEqual([]);
    expect(step).toEqual({
      kind: 'acknowledge',
      licence: RAIL,
      title: 'Licence conditions',
      lead: 'This download is covered by the licence "CreativeML OpenRAIL-M", which sets conditions on its use.',
      note: 'Lists uses that are not allowed.',
      linkLabel: 'Read the licence',
      acceptLabel: 'I understand',
      cancelLabel: 'Cancel',
    });
  });

  it('a non-commercial licence is the dialog: says it plainly, with the box that enables "Download"', () => {
    const [step] = licenceSteps([NC], []);
    expect(step.kind).toBe('non-commercial-dialog');
    expect(step.title).toBe('Non-commercial licence');
    expect(step.lead).toBe(
      'This download is covered by the licence "FLUX.1 [dev] Non-Commercial License". Under this licence the model may not be used commercially.',
    );
    expect(step.note).toBe('Research and personal use only.');
    expect(step.checkboxLabel).toBe('I will not use this model for commercial work');
    expect(step.acceptLabel).toBe('Download');
    expect(step.cancelLabel).toBe('Cancel');
    expect(step.linkLabel).toBe(LICENCE_TEXT.linkLabel);
  });

  it('covers the model and its companions: each licence once, in order, minus the accepted ones', () => {
    expect(licenceSteps([RAIL, MIT, NC, RAIL], []).map((s) => [s.kind, s.licence.id])).toEqual([
      ['acknowledge', 'openrail-m'],
      ['non-commercial-dialog', 'flux-dev-nc'],
    ]);
    expect(licenceSteps([RAIL, NC], ['openrail-m']).map((s) => s.licence.id)).toEqual(['flux-dev-nc']);
    expect(licenceSteps([RAIL, NC], ['openrail-m', 'flux-dev-nc'])).toEqual([]);
  });
});

describe('a link-only entry: "Get ↗" asks before its source page opens (X94)', () => {
  it('the accepting button reads "Open the page" in the confirm and in the dialog; every other text stays', () => {
    const [ack] = licenceSteps([RAIL], [], 'open-page');
    const [dialog] = licenceSteps([NC], [], 'open-page');
    expect(ack?.acceptLabel).toBe('Open the page');
    expect(dialog?.acceptLabel).toBe('Open the page');
    expect({ ...ack, acceptLabel: 'I understand' }).toEqual(licenceSteps([RAIL], [])[0]);
    expect({ ...dialog, acceptLabel: 'Download' }).toEqual(licenceSteps([NC], [])[0]);
    expect(dialog?.checkboxLabel).toBe(LICENCE_TEXT.nonCommercialCheckbox);
  });

  it('a permissive licence, or one already accepted, opens the page at once', () => {
    expect(licenceSteps([MIT], [], 'open-page')).toEqual([]);
    expect(licenceSteps([NC], [NC.id], 'open-page')).toEqual([]);
  });

  it('the gate asks with that button, stores the acceptance, then lets the page open', async () => {
    const { gate, asked, stored } = deps([], [true]);
    expect(await runLicenceGate([NC], gate, 'open-page')).toBe(true);
    expect(asked.map((step) => step.acceptLabel)).toEqual(['Open the page']);
    expect(stored).toEqual([NC.id]);
  });

  it('Cancel keeps the page closed and stores nothing', async () => {
    const { gate, stored } = deps([], [false]);
    expect(await runLicenceGate([NC], gate, 'open-page')).toBe(false);
    expect(stored).toEqual([]);
  });

  it('asks on a link-only row only: beside a Download button "Get ↗" just shows the page', () => {
    expect(sourcePageAsksFirst({ hasDownload: false })).toBe(true);
    expect(sourcePageAsksFirst({ hasDownload: true })).toBe(false);
  });
});

describe('profileLicences', () => {
  const profiles = [
    { id: 'a', licence: RAIL, companionLicences: [MIT, NC] },
    { id: 'b', companionLicences: [NC] },
    { id: 'c' },
  ];

  it("gives a card's own licence first, then its companions'", () => {
    expect(profileLicences(profiles, 'a')).toEqual([RAIL, MIT, NC]);
    expect(profileLicences(profiles, 'b')).toEqual([NC]);
  });

  it('gives nothing for a card without licence data or an unknown id', () => {
    expect(profileLicences(profiles, 'c')).toEqual([]);
    expect(profileLicences(profiles, 'nope')).toEqual([]);
  });

  it('takes the rows of the Python / 3D catalogue: a required licence, no companions', () => {
    const rows: Array<Pick<PythonModelStatusIpc, 'id' | 'licence'>> = [
      { id: 'triposr', licence: MIT },
      { id: 'tool-nc', licence: NC },
    ];
    expect(profileLicences(rows, 'triposr')).toEqual([MIT]);
    expect(profileLicences(rows, 'tool-nc')).toEqual([NC]);
  });
});

describe('runLicenceGate', () => {
  it('lets a permissive download through without reading or asking anything', async () => {
    const { gate, asked } = deps([], []);
    expect(await runLicenceGate([MIT, undefined], gate)).toBe(true);
    expect(gate.loadAccepted).not.toHaveBeenCalled();
    expect(asked).toEqual([]);
  });

  it('asks once, stores the licence id, then lets the download start', async () => {
    const { gate, stored, asked } = deps([], [true]);
    expect(await runLicenceGate([RAIL], gate)).toBe(true);
    expect(asked.map((s) => s.kind)).toEqual(['acknowledge']);
    expect(stored).toEqual(['openrail-m']);
    expect(gate.loadAccepted).toHaveBeenCalledTimes(1);
  });

  it('does not ask again for a licence that is already accepted', async () => {
    const { gate, stored, asked } = deps(['openrail-m'], []);
    expect(await runLicenceGate([RAIL, MIT], gate)).toBe(true);
    expect(asked).toEqual([]);
    expect(stored).toEqual([]);
  });

  it('Cancel stops the download and stores nothing', async () => {
    const { gate, stored } = deps([], [false]);
    expect(await runLicenceGate([NC], gate)).toBe(false);
    expect(stored).toEqual([]);
  });

  it('runs every step in order; a later Cancel stops it but keeps what was accepted before', async () => {
    const { gate, stored, asked } = deps([], [true, false]);
    expect(await runLicenceGate([RAIL, NC], gate)).toBe(false);
    expect(asked.map((s) => s.licence.id)).toEqual(['openrail-m', 'flux-dev-nc']);
    expect(stored).toEqual(['openrail-m']);
  });

  it('asks when the stored list cannot be read (a failed answer or a throw)', async () => {
    const failed = deps([], [true], { loadAccepted: async () => ({ success: false, acceptedIds: [], error: 'x' }) });
    expect(await runLicenceGate([RAIL], failed.gate)).toBe(true);
    expect(failed.asked).toHaveLength(1);

    const thrown = deps([], [true], {
      loadAccepted: async () => {
        throw new Error('no handler');
      },
    });
    expect(await runLicenceGate([RAIL], thrown.gate)).toBe(true);
    expect(thrown.asked).toHaveLength(1);
  });

  it('shows the same step again with the error when the acceptance cannot be stored', async () => {
    const answers = [
      { success: false, acceptedIds: [], error: 'disk full' },
      { success: true, acceptedIds: ['openrail-m'] },
    ];
    const retry = deps([], [true, true], { storeAccepted: vi.fn(async () => answers.shift() ?? ok()) });
    expect(await runLicenceGate([RAIL], retry.gate)).toBe(true);
    expect(retry.asked.map((s) => s.error)).toEqual([undefined, 'disk full']);

    const givenUp = deps([], [true, false], {
      storeAccepted: async () => {
        throw new Error('ipc down');
      },
    });
    expect(await runLicenceGate([RAIL], givenUp.gate)).toBe(false);
    expect(givenUp.asked.map((s) => s.error)).toEqual([undefined, 'ipc down']);
  });
});

describe('splitCatalogSections and licences', () => {
  it('never lists a non-commercial model under Recommended, even with a stale flag', () => {
    const profiles = [
      { id: 'nc', installed: false, recommended: true, licence: NC },
      { id: 'rail', installed: false, recommended: true, licence: RAIL },
      { id: 'bare', installed: false, recommended: true },
    ];
    const split = splitCatalogSections(profiles);
    expect(split.recommended.map((p) => p.id)).toEqual(['rail', 'bare']);
    expect(split.all.map((p) => p.id)).toEqual(['nc', 'rail', 'bare']);
  });
});
