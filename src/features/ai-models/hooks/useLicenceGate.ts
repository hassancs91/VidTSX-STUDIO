import { useCallback, useEffect, useRef, useState } from 'react';
import type { ModelLicence } from '@shared/model-library/licence';
import { runLicenceGate, type LicenceStep } from '../services/licence-gate';

type Licences = ReadonlyArray<ModelLicence | undefined>;

/**
 * The licence gate for any card with a `licence` (plan L2). `ensureAccepted`
 * reads the accepted ids, shows each open step through `step` (render
 * `<LicencePrompt>` with `accept` / `cancel`), stores each acceptance, and
 * resolves false when the user cancels. `guard` wraps a download action so it
 * runs only after the gate passed.
 */
export function useLicenceGate() {
  const [step, setStep] = useState<LicenceStep | null>(null);
  const settle = useRef<((accepted: boolean) => void) | null>(null);
  const running = useRef(false);

  const answer = useCallback((accepted: boolean) => {
    const resolve = settle.current;
    settle.current = null;
    setStep(null);
    resolve?.(accepted);
  }, []);

  // A page that goes away with the prompt open counts as Cancel.
  useEffect(
    () => () => {
      settle.current?.(false);
      settle.current = null;
    },
    [],
  );

  const ask = useCallback(
    (next: LicenceStep) =>
      new Promise<boolean>((resolve) => {
        settle.current = resolve;
        setStep(next);
      }),
    [],
  );

  const ensureAccepted = useCallback(
    async (licences: Licences): Promise<boolean> => {
      if (running.current) return false;
      running.current = true;
      try {
        return await runLicenceGate(licences, {
          loadAccepted: () => window.api.licenceAcksGet(),
          storeAccepted: (licenceId) => window.api.licenceAcksAdd({ licenceId }),
          ask,
        });
      } finally {
        running.current = false;
      }
    },
    [ask],
  );

  const guard = useCallback(
    (licencesOf: (id: string) => Licences, run: (id: string) => unknown) =>
      async (id: string): Promise<void> => {
        if (await ensureAccepted(licencesOf(id))) await run(id);
      },
    [ensureAccepted],
  );

  const accept = useCallback(() => answer(true), [answer]);
  const cancel = useCallback(() => answer(false), [answer]);

  return { step, ensureAccepted, guard, accept, cancel };
}
