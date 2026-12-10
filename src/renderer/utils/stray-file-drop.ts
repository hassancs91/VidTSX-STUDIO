// X182: a file dropped OUTSIDE every drop zone must not replace the app.
// Chromium's default for such a drop is to open the file in the window, and
// nothing else stops it (main has no `will-navigate` handler for the app
// window). So every file drag that no zone took has its default cancelled
// here, on `dragover` (which makes the page the drop target) and on `drop`.
//
// Who runs first: a zone built on React handlers runs before these listeners
// (React listens on the root, below `window`) and marks the drag it takes
// with preventDefault(), so the guard leaves it. A zone that listens on
// `window` itself (the TSX workspace) is registered later and runs AFTER the
// guard. That is why the guard only cancels the default and never sets
// `dropEffect`: 'none' would take the drop away from that zone.
// The app's own drags (cards, tree rows, nodes) carry no `Files` and pass untouched.

/** The part of a drag event the guard reads (a DOM `DragEvent` fits). */
export interface FileDragEventLike {
  readonly defaultPrevented: boolean;
  readonly dataTransfer: { readonly types: ArrayLike<string> } | null;
  preventDefault(): void;
}

/** A drag that carries files from the OS and that no drop zone took. */
export function isStrayFileDrag(event: FileDragEventLike): boolean {
  if (event.defaultPrevented || !event.dataTransfer) return false;
  return Array.from(event.dataTransfer.types).includes('Files');
}

/** Cancels the default of a stray file drag (no navigation). Returns whether it did. */
export function refuseStrayFileDrag(event: FileDragEventLike): boolean {
  if (!isStrayFileDrag(event)) return false;
  event.preventDefault();
  return true;
}

/** Called once from main.tsx (the same listener is never added twice). */
export function installStrayFileDropGuard(): void {
  window.addEventListener('dragover', refuseStrayFileDrag);
  window.addEventListener('drop', refuseStrayFileDrag);
}
