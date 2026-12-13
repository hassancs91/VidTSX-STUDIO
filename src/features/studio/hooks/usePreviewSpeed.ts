import { useCallback, useState } from 'react';
import { clampSpeed, parseStoredSpeed, stepSpeed } from '../services/preview-speed';

const KEY = 'studio.preview.speed';

function readSpeed(): number {
  try {
    return parseStoredSpeed(window.localStorage.getItem(KEY));
  } catch {
    return 1; // storage is blocked: start at normal speed
  }
}

/** How fast the preview plays, remembered on this machine. For watching only:
 *  the document and the export never see it. */
export function usePreviewSpeed(): { speed: number; setSpeed: (value: number) => void; step: (direction: 1 | -1) => void } {
  const [speed, setState] = useState(readSpeed);

  const setSpeed = useCallback((value: number) => {
    const next = clampSpeed(value);
    setState(next);
    try {
      window.localStorage.setItem(KEY, String(next));
    } catch {
      // Storage is full or blocked: the speed just is not remembered.
    }
  }, []);

  const step = useCallback((direction: 1 | -1) => setSpeed(stepSpeed(speed, direction)), [speed, setSpeed]);

  return { speed, setSpeed, step };
}
