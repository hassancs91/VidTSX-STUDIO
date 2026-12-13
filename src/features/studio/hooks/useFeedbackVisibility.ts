import { useCallback, useEffect } from 'react';
import { useStoredChoice } from './useStoredChoice';

const KEY = 'studio.preview.feedback';
const CHOICES = ['shown', 'hidden'] as const;

/**
 * Whether feedback is painted over the preview picture, remembered on this
 * machine. Starting a drawing turns it back on, so nobody draws without
 * seeing the ink.
 */
export function useFeedbackVisibility(drawing: boolean): { shown: boolean; toggle: () => void } {
  const [choice, setChoice] = useStoredChoice(KEY, CHOICES, 'shown');

  useEffect(() => {
    if (drawing) setChoice('shown');
  }, [drawing, setChoice]);

  const toggle = useCallback(() => setChoice(choice === 'shown' ? 'hidden' : 'shown'), [choice, setChoice]);
  return { shown: choice === 'shown', toggle };
}
