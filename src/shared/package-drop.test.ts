import { describe, expect, it } from 'vitest';
import { FLOW_PACKAGE_EXT } from './flows/flow-package';
import { PACK_PACKAGE_EXT, packPackageExtensions } from './studio/pack-package';
import {
  PACK_DROP_ACCEPT,
  PACKAGE_DROP_EXT,
  enqueueDropPaths,
  packageDropMessage,
  packageKindOf,
  planPackageDrop,
  resolvePackageDrop,
  takeNextDrop,
} from './package-drop';

describe('a panel zone that takes a pack or a single package of its kind (X181)', () => {
  it('takes what the panel’s Import picker offers, in the same order', () => {
    expect(PACK_DROP_ACCEPT.transition.extensions).toEqual(packPackageExtensions(['transition']));
    expect(PACK_DROP_ACCEPT.filter.extensions).toEqual(packPackageExtensions(['filter']));
  });

  it('takes a pack and a single package of its kind, any case, and leaves the other kind out', () => {
    const names = ['Vol1.vidtsxpack', 'Glow.VidtsxTransition', 'grain.vidtsxfilter', 'notes.txt'];
    expect(planPackageDrop('pack', names, PACK_DROP_ACCEPT.transition)).toEqual({
      accepted: [0, 1],
      unsupported: ['grain.vidtsxfilter', 'notes.txt'],
    });
    expect(planPackageDrop('pack', names, PACK_DROP_ACCEPT.filter)).toEqual({
      accepted: [0, 2],
      unsupported: ['Glow.VidtsxTransition', 'notes.txt'],
    });
  });

  it('without a list, the pack zone still takes the pack alone', () => {
    expect(planPackageDrop('pack', ['Vol1.vidtsxpack', 'glow.vidtsxtransition'])).toEqual({
      accepted: [0],
      unsupported: ['glow.vidtsxtransition'],
    });
  });

  it('names every extension the zone takes in its message', () => {
    expect(packageDropMessage('pack', ['notes.txt'], [], PACK_DROP_ACCEPT.transition)).toBe(
      '"notes.txt" is not a transition package (.vidtsxpack, .vidtsxtransition).',
    );
    expect(packageDropMessage('pack', ['a.txt', 'b.vidtsxtransition'], [], PACK_DROP_ACCEPT.filter)).toBe(
      'Not filter packages (.vidtsxpack, .vidtsxfilter): a.txt, b.vidtsxtransition.',
    );
  });

  it('hands the single package’s path to the import and reads no path for the rest', () => {
    const asked: number[] = [];
    const result = resolvePackageDrop(
      'pack',
      ['glow.vidtsxtransition', 'notes.txt'],
      (index) => {
        asked.push(index);
        return 'C:\\drop\\glow.vidtsxtransition';
      },
      PACK_DROP_ACCEPT.transition,
    );
    expect(result).toEqual({
      paths: ['C:\\drop\\glow.vidtsxtransition'],
      message: '"notes.txt" is not a transition package (.vidtsxpack, .vidtsxtransition).',
    });
    expect(asked).toEqual([0]);
  });
});

describe('takeNextDrop', () => {
  it('takes the first waiting path and leaves the rest, in drop order', () => {
    const queue = ['C:\\a.vidtsxflow', 'C:\\b.vidtsxflow', 'C:\\c.vidtsxflow'];
    expect(takeNextDrop(queue, false)).toEqual({
      next: 'C:\\a.vidtsxflow',
      rest: ['C:\\b.vidtsxflow', 'C:\\c.vidtsxflow'],
    });
    expect(queue).toHaveLength(3);
  });

  it('takes nothing while an import runs or its question is open', () => {
    expect(takeNextDrop(['C:\\a.vidtsxflow', 'C:\\b.vidtsxflow'], true)).toBeNull();
  });

  it('takes nothing from an empty list', () => {
    expect(takeNextDrop([], false)).toBeNull();
  });

  it('empties the list with the last path', () => {
    expect(takeNextDrop(['C:\\a.vidtsxflow'], false)).toEqual({ next: 'C:\\a.vidtsxflow', rest: [] });
  });
});

describe('PACKAGE_DROP_EXT', () => {
  it('is each package’s own extension', () => {
    expect(PACKAGE_DROP_EXT).toEqual({ pack: PACK_PACKAGE_EXT, flow: FLOW_PACKAGE_EXT });
  });
});

describe('enqueueDropPaths', () => {
  it('adds the dropped paths behind the ones waiting, in drop order', () => {
    expect(enqueueDropPaths(['C:\\a.vidtsxpack'], ['C:\\b.vidtsxpack', 'C:\\c.vidtsxpack'])).toEqual([
      'C:\\a.vidtsxpack',
      'C:\\b.vidtsxpack',
      'C:\\c.vidtsxpack',
    ]);
  });

  it('does not add a path that is already waiting, and leaves the old list alone', () => {
    const waiting = ['C:\\a.vidtsxpack'];
    expect(enqueueDropPaths(waiting, ['C:\\a.vidtsxpack', 'C:\\b.vidtsxpack', 'C:\\b.vidtsxpack'])).toEqual([
      'C:\\a.vidtsxpack',
      'C:\\b.vidtsxpack',
    ]);
    expect(waiting).toEqual(['C:\\a.vidtsxpack']);
  });
});

// B-inv-8: what a drop zone does with the files dropped on it, from their
// names alone. A pack zone (Studio Transitions / Filters) takes `.vidtsxpack`,
// the flow zone (Flows) takes `.vidtsxflow`, everything else is named once.

describe('packageKindOf', () => {
  it('a .vidtsxpack is a pack and a .vidtsxflow is a flow', () => {
    expect(packageKindOf('volume-01.vidtsxpack')).toBe('pack');
    expect(packageKindOf('vidtsx.thumbnail.vidtsxflow')).toBe('flow');
  });

  it('matches the extension whatever its case', () => {
    expect(packageKindOf('Volume 01.VIDTSXPACK')).toBe('pack');
    expect(packageKindOf('Thumb.VidTsxFlow')).toBe('flow');
  });

  it('anything else is nothing', () => {
    for (const name of ['notes.txt', 'clip.mp4', 'vidtsxpack', 'volume-01.vidtsxpack.txt', 'wipe.vidtsxtransition', '']) {
      expect(packageKindOf(name)).toBeNull();
    }
  });
});

describe('planPackageDrop', () => {
  it('a pack zone takes a pack, a flow zone takes a flow', () => {
    expect(planPackageDrop('pack', ['volume-01.vidtsxpack'])).toEqual({ accepted: [0], unsupported: [] });
    expect(planPackageDrop('flow', ['thumb.vidtsxflow'])).toEqual({ accepted: [0], unsupported: [] });
  });

  it('several files: each one the zone takes, by its place in the drop, in order', () => {
    expect(planPackageDrop('pack', ['b.vidtsxpack', 'notes.txt', 'a.VIDTSXPACK'])).toEqual({
      accepted: [0, 2],
      unsupported: ['notes.txt'],
    });
  });

  it('the other zone’s package is not taken here', () => {
    expect(planPackageDrop('pack', ['thumb.vidtsxflow'])).toEqual({ accepted: [], unsupported: ['thumb.vidtsxflow'] });
    expect(planPackageDrop('flow', ['volume-01.vidtsxpack'])).toEqual({ accepted: [], unsupported: ['volume-01.vidtsxpack'] });
  });

  it('an unsupported name is listed once', () => {
    expect(planPackageDrop('flow', ['a.txt', 'a.txt', 'b.png', 'ok.vidtsxflow'])).toEqual({
      accepted: [3],
      unsupported: ['a.txt', 'b.png'],
    });
  });

  it('nothing dropped is nothing to do', () => {
    expect(planPackageDrop('pack', [])).toEqual({ accepted: [], unsupported: [] });
  });
});

describe('packageDropMessage', () => {
  it('says nothing when every file was taken', () => {
    expect(packageDropMessage('pack', [])).toBeNull();
    expect(packageDropMessage('flow', [], [])).toBeNull();
  });

  it('names the one unsupported file', () => {
    expect(packageDropMessage('pack', ['notes.txt'])).toBe('"notes.txt" is not a pack file (.vidtsxpack).');
    expect(packageDropMessage('flow', ['clip.mp4'])).toBe('"clip.mp4" is not a flow file (.vidtsxflow).');
  });

  it('names several in one line', () => {
    expect(packageDropMessage('flow', ['a.txt', 'b.png'])).toBe('Not flow files (.vidtsxflow): a.txt, b.png.');
  });

  it('cuts a long list after three names', () => {
    expect(packageDropMessage('pack', ['a.txt', 'b.txt', 'c.txt', 'd.txt', 'e.txt'])).toBe(
      'Not pack files (.vidtsxpack): a.txt, b.txt, c.txt and 2 more.',
    );
  });

  it('names a file whose place on disk could not be read', () => {
    expect(packageDropMessage('pack', [], ['volume-01.vidtsxpack'])).toBe(
      'Could not read where "volume-01.vidtsxpack" is. Use Import instead.',
    );
  });

  it('puts both kinds of trouble in one message', () => {
    expect(packageDropMessage('pack', ['notes.txt'], ['a.vidtsxpack', 'b.vidtsxpack'])).toBe(
      '"notes.txt" is not a pack file (.vidtsxpack). Could not read where these are: a.vidtsxpack, b.vidtsxpack. Use Import instead.',
    );
  });
});

describe('resolvePackageDrop', () => {
  it('reads the path of the files the zone takes only, in drop order', () => {
    const asked: number[] = [];
    const result = resolvePackageDrop('pack', ['b.vidtsxpack', 'notes.txt', 'a.vidtsxpack'], (index) => {
      asked.push(index);
      return `C:\\drop\\${index}.vidtsxpack`;
    });
    expect(asked).toEqual([0, 2]);
    expect(result).toEqual({
      paths: ['C:\\drop\\0.vidtsxpack', 'C:\\drop\\2.vidtsxpack'],
      message: '"notes.txt" is not a pack file (.vidtsxpack).',
    });
  });

  it('a clean drop has no message', () => {
    expect(resolvePackageDrop('flow', ['thumb.vidtsxflow'], () => 'C:\\drop\\thumb.vidtsxflow')).toEqual({
      paths: ['C:\\drop\\thumb.vidtsxflow'],
      message: null,
    });
  });

  it('a file with no place on disk is named and the others still go', () => {
    const result = resolvePackageDrop('flow', ['a.vidtsxflow', 'b.vidtsxflow'], (index) => (index === 0 ? '' : 'C:\\drop\\b.vidtsxflow'));
    expect(result).toEqual({
      paths: ['C:\\drop\\b.vidtsxflow'],
      message: 'Could not read where "a.vidtsxflow" is. Use Import instead.',
    });
  });

  it('a drop of unsupported files only imports nothing', () => {
    const pathOf = (): string => {
      throw new Error('no path is read for an unsupported file');
    };
    expect(resolvePackageDrop('pack', ['notes.txt', 'clip.mp4'], pathOf)).toEqual({
      paths: [],
      message: 'Not pack files (.vidtsxpack): notes.txt, clip.mp4.',
    });
  });
});
