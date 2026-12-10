// A drop zone for package files (B-inv-8): the Studio Transitions / Filters
// panels (`pack`) and the Flows gallery (`flow`). Thin: the rule is
// `resolvePackageDrop` (shared/package-drop.ts), the path comes from the
// preload (`pathForDroppedFile`), and the import itself stays the panel's own.
//
// Only a drag that carries files from the OS lights the zone or is taken by
// it: the app's own drags (cards, clips, nodes) pass through untouched.

import { useCallback, useState, type CSSProperties, type DragEvent } from 'react';
import { resolvePackageDrop, type PackageDropAccept, type PackageDropKind } from '../package-drop';

/**
 * The zone's look while a file is dragged over it: the dashed accent outline
 * the Agents gallery already uses for its drop (existing tokens, no new colour).
 */
export const PACKAGE_DROP_OVER_STYLE: CSSProperties = {
  outline: '1px dashed var(--color-accent)',
  outlineOffset: '-4px',
  backgroundColor: 'var(--color-app-raise)',
};

export interface PackageDropZone {
  /** A file drag is over the zone right now. */
  over: boolean;
  /** Spread on the zone's element. */
  zoneProps: {
    'data-drop-zone': PackageDropKind;
    'data-drop-over'?: 'true';
    onDragEnter: (event: DragEvent<HTMLElement>) => void;
    onDragOver: (event: DragEvent<HTMLElement>) => void;
    onDragLeave: (event: DragEvent<HTMLElement>) => void;
    onDrop: (event: DragEvent<HTMLElement>) => void;
  };
}

function carriesFiles(event: DragEvent<HTMLElement>): boolean {
  return Array.from(event.dataTransfer.types).includes('Files');
}

/**
 * @param onPaths the panel's import, given the dropped packages' paths in drop order
 * @param onMessage where the panel shows an import error (unsupported / unreadable files)
 * @param accept what the zone takes when that is more than its kind’s one extension;
 *   pass a module constant (`PACK_DROP_ACCEPT.transition`): the drop handler depends on it
 */
export function usePackageDropZone(
  zone: PackageDropKind,
  onPaths: (paths: string[]) => void,
  onMessage: (message: string) => void,
  accept?: PackageDropAccept,
): PackageDropZone {
  const [over, setOver] = useState(false);

  const onDragOver = useCallback((event: DragEvent<HTMLElement>) => {
    if (!carriesFiles(event)) return;
    event.preventDefault();
    event.dataTransfer.dropEffect = 'copy';
    setOver(true);
  }, []);

  const onDragLeave = useCallback((event: DragEvent<HTMLElement>) => {
    // Moving onto a child fires a leave too: only a real exit clears the state.
    const next = event.relatedTarget;
    if (next instanceof Node && event.currentTarget.contains(next)) return;
    setOver(false);
  }, []);

  const onDrop = useCallback(
    (event: DragEvent<HTMLElement>) => {
      if (!carriesFiles(event)) return;
      event.preventDefault();
      setOver(false);
      const files = Array.from(event.dataTransfer.files);
      const { paths, message } = resolvePackageDrop(
        zone,
        files.map((file) => file.name),
        (index) => window.api.pathForDroppedFile(files[index]),
        accept,
      );
      if (message) onMessage(message);
      if (paths.length > 0) onPaths(paths);
    },
    [zone, onPaths, onMessage, accept],
  );

  return {
    over,
    zoneProps: {
      'data-drop-zone': zone,
      ...(over ? { 'data-drop-over': 'true' as const } : {}),
      onDragEnter: onDragOver,
      onDragOver,
      onDragLeave,
      onDrop,
    },
  };
}
