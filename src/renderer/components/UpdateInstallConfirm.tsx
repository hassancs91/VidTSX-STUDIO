import { useCallback, useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { Modal } from '@shared/components/Modal';
import { Button } from '@shared/components/Button';
import { useToast } from '../contexts/ToastContext';
import {
  UPDATE_INSTALL_REQUEST_EVENT,
  type UpdateInstallRequestDetail,
} from '../services/update-install-request';

/**
 * The one confirm step before an update installs (see
 * `services/update-install-request.ts`). Portaled to <body> so it sits above
 * the Settings modal, which can also ask for it.
 */
export function UpdateInstallConfirm() {
  const { showToast } = useToast();
  const [request, setRequest] = useState<UpdateInstallRequestDetail | null>(null);
  const [starting, setStarting] = useState(false);

  useEffect(() => {
    const onRequest = (e: Event) => {
      const detail = (e as CustomEvent<UpdateInstallRequestDetail>).detail;
      setRequest({ version: detail?.version ?? null });
    };
    window.addEventListener(UPDATE_INSTALL_REQUEST_EVENT, onRequest);
    return () => window.removeEventListener(UPDATE_INSTALL_REQUEST_EVENT, onRequest);
  }, []);

  const close = useCallback(() => {
    if (!starting) setRequest(null);
  }, [starting]);

  const install = useCallback(async () => {
    setStarting(true);
    try {
      const res = await window.api.updaterInstall();
      if (res && !res.success) {
        const why =
          res.reason === 'busy'
            ? `Can't restart yet — ${res.blockers?.join(', ') ?? 'work in progress'}.`
            : res.error ?? "The update couldn't start. Try again from Settings → Updates.";
        showToast(why, 'info');
        setRequest(null);
      }
      // On success the app is shutting down; leave the dialog up until it goes.
    } catch {
      showToast("The update couldn't start. Try again from Settings → Updates.", 'info');
      setRequest(null);
    } finally {
      setStarting(false);
    }
  }, [showToast]);

  if (!request) return null;
  const what = request.version ? `version ${request.version}` : 'the update';

  return createPortal(
    <Modal isOpen onClose={close} title="Restart to update">
      <div className="flex max-w-[380px] flex-col gap-4" data-update-install-confirm>
        <p className="text-[12px] leading-relaxed text-text-secondary">
          VidTSX Studio will close while {what} installs. This takes a few minutes, and nothing
          shows on screen meanwhile. The app reopens by itself when it is done.
        </p>
        <div className="flex justify-end gap-2">
          <Button variant="secondary" onClick={close} disabled={starting}>
            Not now
          </Button>
          <Button variant="primary" onClick={() => void install()} disabled={starting}>
            {starting ? 'Closing…' : 'Restart & install'}
          </Button>
        </div>
      </div>
    </Modal>,
    document.body,
  );
}
