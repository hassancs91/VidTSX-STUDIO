import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  installStrayFileDropGuard,
  isStrayFileDrag,
  refuseStrayFileDrag,
  type FileDragEventLike,
} from './stray-file-drop';

interface FakeDrag extends FileDragEventLike {
  dataTransfer: { types: string[]; dropEffect: string } | null;
  prevented: number;
}

/** A drag event as the guard reads it; `types: null` = no dataTransfer at all. */
function drag(types: string[] | null, defaultPrevented = false): FakeDrag {
  return {
    defaultPrevented,
    dataTransfer: types ? { types, dropEffect: 'copy' } : null,
    prevented: 0,
    preventDefault() {
      this.prevented += 1;
    },
  };
}

describe('isStrayFileDrag', () => {
  it('is a drag that carries files and that no zone took', () => {
    expect(isStrayFileDrag(drag(['Files']))).toBe(true);
    expect(isStrayFileDrag(drag(['text/uri-list', 'Files']))).toBe(true);
  });

  it('leaves a drag a drop zone already took (the zone called preventDefault)', () => {
    expect(isStrayFileDrag(drag(['Files'], true))).toBe(false);
  });

  it('leaves the app’s own drags: they carry no files', () => {
    expect(isStrayFileDrag(drag(['text/plain']))).toBe(false);
    expect(isStrayFileDrag(drag([]))).toBe(false);
    expect(isStrayFileDrag(drag(null))).toBe(false);
  });
});

describe('refuseStrayFileDrag', () => {
  it('stops the default (the window opening the file)', () => {
    const event = drag(['Files']);
    expect(refuseStrayFileDrag(event)).toBe(true);
    expect(event.prevented).toBe(1);
  });

  // The TSX workspace listens on `window` itself and is registered AFTER the
  // guard, so it runs after it: with dropEffect 'none' its drop would never come.
  it('leaves dropEffect alone, so a zone that runs after the guard still gets its drop', () => {
    const event = drag(['Files']);
    refuseStrayFileDrag(event);
    expect(event.dataTransfer?.dropEffect).toBe('copy');
  });

  it('does not touch a drag a zone took', () => {
    const event = drag(['Files'], true);
    expect(refuseStrayFileDrag(event)).toBe(false);
    expect(event.prevented).toBe(0);
  });

  it('does not touch the app’s own drags', () => {
    const event = drag(['application/x-vidtsx-asset']);
    expect(refuseStrayFileDrag(event)).toBe(false);
    expect(event.prevented).toBe(0);
  });
});

describe('installStrayFileDropGuard', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('listens for dragover and drop on the window and refuses a stray file there', () => {
    const listeners = new Map<string, (event: FileDragEventLike) => unknown>();
    vi.stubGlobal('window', {
      addEventListener: (type: string, listener: (event: FileDragEventLike) => unknown) => {
        listeners.set(type, listener);
      },
    });

    installStrayFileDropGuard();

    expect(Array.from(listeners.keys()).sort()).toEqual(['dragover', 'drop']);
    for (const type of ['dragover', 'drop']) {
      const event = drag(['Files']);
      listeners.get(type)?.(event);
      expect(event.prevented).toBe(1);
      expect(event.dataTransfer?.dropEffect).toBe('copy');
    }
  });
});
