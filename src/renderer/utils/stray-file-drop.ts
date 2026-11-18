// X182: a file dropped OUTSIDE every drop zone must not replace the app.
// Chromium's default for such a drop is to open the file in the window, and
// nothing else stops it (main has no `will-navigate` handler for the app
// window). A drop zone marks the drag it takes with preventDefault(), and its
// handler runs first (React listens on the root, below `window`), so only a
// file drag that no zone took is refused here. The app's own drags (cards,
// tree rows, nodes) carry no `Files` and pass untouched.

/** The part of a drag event the guard reads (a DOM `DragEvent` fits). */
export interface FileDragEventLike {
  readonly defaultPrevented: boolean;
  readonly dataTransfer: { readonly types: ArrayLike<string>; dropEffect: string } | null;
  preventDefault(): void;
}

/** A drag that carries files from the OS and that no drop zone took. */
export function isStrayFileDrag(event: FileDragEventLike): boolean {
  if (event.defaultPrevented || !event.dataTransfer) return false;
  return Array.from(event.dataTransfer.types).includes('Files');
}

/**
 * Refuses a stray file drag: no navigation, and the cursor shows that nothing
 * takes the file here. Returns whether it did.
 */
export function refuseStrayFileDrag(event: FileDragEventLike): boolean {
  if (!isStrayFileDrag(event) || !event.dataTransfer) return false;
  event.preventDefault();
  event.dataTransfer.dropEffect = 'none';
  return true;
}

/** Called once from main.tsx (the same listener is never added twice). */
export function installStrayFileDropGuard(): void {
  window.addEventListener('dragover', refuseStrayFileDrag);
  window.addEventListener('drop', refuseStrayFileDrag);
}
