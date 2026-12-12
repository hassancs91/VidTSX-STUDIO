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
 * The confirm before an update installs (see `services/update-install-request.ts`;
 * the tray's update entry opens it too, T26). While work is running the update
 * waits: a second step says what "Install now" stops. Portaled to <body> so it
 * sits above the Settings modal, which can also ask for it.
 */
export function UpdateInstallConfirm() {
  const { showToast } = useToast();
  const [request, setRequest] = useState<UpdateInstallRequestDetail | null>(null);
  const [busy, setBusy] = useState<string[] | null>(null);
  const [starting, setStarting] = useState(false);

  useEffect(() => {
    const onRequest = (e: Event) => {
      const detail = (e as CustomEvent<UpdateInstallRequestDetail>).detail;
      setBusy(null);
      setRequest({ version: detail?.version ?? null });
    };
    window.addEventListener(UPDATE_INSTALL_REQUEST_EVENT, onRequest);
    const offTray = window.api.onUpdaterOpenConfirm?.((data) => {
      setBusy(null);
      setRequest({ version: data?.version ?? null });
    });
    return () => {
      window.removeEventListener(UPDATE_INSTALL_REQUEST_EVENT, onRequest);
      offTray?.();
    };
  }, []);

  const close = useCallback(() => {
    if (!starting) {
      setRequest(null);
      setBusy(null);
    }
  }, [starting]);

  const install = useCallback(async (force: boolean) => {
    setStarting(true);
    try {
      const res = await window.api.updaterInstall(force ? { force: true } : undefined);
      if (res && !res.success) {
        if (res.reason === 'busy' && !force) {
          // The update waits; the second step asks before stopping the work.
          setBusy(res.blockers?.length ? res.blockers : ['Work is in progress']);
          return;
        }
        showToast(res.error ?? "The update couldn't start. Try again from Settings → Updates.", 'info');
        setRequest(null);
        setBusy(null);
      }
      // On success the app is shutting down; leave the dialog up until it goes.
    } catch {
      showToast("The update couldn't start. Try again from Settings → Updates.", 'info');
      setRequest(null);
      setBusy(null);
    } finally {
      setStarting(false);
    }
  }, [showToast]);

  if (!request) return null;
  const what = request.version ? `version ${request.version}` : 'the update';

  if (busy) {
    return createPortal(
      <Modal isOpen onClose={close} title="Work is still running">
        <div className="flex max-w-[380px] flex-col gap-4" data-update-install-busy>
          <p className="text-[12px] leading-relaxed text-text-secondary">
            {busy.join(', ')}. The update can wait until this is done.
          </p>
          <p className="text-[12px] leading-relaxed text-text-secondary">
            If you install now, queued renders start over after the update. Downloads, AI generations
            and anything a flow or Studio was making have to be started again.
          </p>
          <div className="flex justify-end gap-2">
            <Button variant="secondary" onClick={close} disabled={starting}>
              Wait
            </Button>
            <Button variant="primary" onClick={() => void install(true)} disabled={starting}>
              {starting ? 'Closing…' : 'Install now'}
            </Button>
          </div>
        </div>
      </Modal>,
      document.body,
    );
  }

  return createPortal(
    <Modal isOpen onClose={close} title="Restart to update">
      <div className="flex max-w-[380px] flex-col gap-4" data-update-install-confirm>
        <p className="text-[12px] leading-relaxed text-text-secondary">
          VidTSX Studio closes while {what} installs and reopens by itself. It takes a few minutes,
          and you won't see anything on screen until then.
        </p>
        <div className="flex justify-end gap-2">
          <Button variant="secondary" onClick={close} disabled={starting}>
            Not now
          </Button>
          <Button variant="primary" onClick={() => void install(false)} disabled={starting}>
            {starting ? 'Closing…' : 'Restart & install'}
          </Button>
        </div>
      </div>
    </Modal>,
    document.body,
  );
}
