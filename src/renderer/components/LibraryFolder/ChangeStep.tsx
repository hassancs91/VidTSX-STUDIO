import { useState } from 'react';
import { Button, ProgressBar } from '@shared/components';
import type { LibrarySwitchState } from '@shared/types/library-folder';
import type { LibraryFolderApi } from '../../hooks/useLibraryFolder';
import { progressPercent, progressText } from '../../services/library-folder-text';
import { DialogButtons, DialogProblem, DialogText } from './FolderDialogShell';

/** A change under way: copying, stopped, or waiting for the restart. */
export function ChangeStep({ change, api, onClose }: {
  change: LibrarySwitchState;
  api: Pick<LibraryFolderApi, 'stop' | 'resume' | 'cancel' | 'error'>;
  onClose: () => void;
}) {
  const [busy, setBusy] = useState(false);
  const act = async (action: () => Promise<unknown>) => {
    setBusy(true);
    try {
      await action();
    } finally {
      setBusy(false);
    }
  };

  if (change.status === 'ready') return <RestartStep change={change} api={api} onClose={onClose} />;

  if (change.status === 'copying') {
    return (
      <>
        <DialogText>Copying your library to {change.to}. You can keep working.</DialogText>
        <ProgressBar value={progressPercent(change)} />
        <DialogText>{progressText(change)}</DialogText>
        {api.error && <DialogProblem>{api.error}</DialogProblem>}
        <DialogButtons>
          <Button variant="secondary" size="md" disabled={busy} onClick={() => void act(api.stop)}>Stop</Button>
          <Button variant="primary" size="md" onClick={onClose}>Hide</Button>
        </DialogButtons>
      </>
    );
  }

  return (
    <>
      <DialogText>The copy to {change.to} stopped. The Studio still uses the old folder.</DialogText>
      {(api.error ?? change.error) && <DialogProblem>{api.error ?? change.error}</DialogProblem>}
      <DialogButtons>
        <Button variant="danger" size="md" disabled={busy} onClick={() => void act(api.cancel)}>Remove the unfinished copy</Button>
        <Button variant="secondary" size="md" onClick={onClose}>Close</Button>
        <Button variant="hero" size="md" disabled={busy} onClick={() => void act(api.resume)}>Continue</Button>
      </DialogButtons>
    </>
  );
}

function RestartStep({ change, api, onClose }: {
  change: LibrarySwitchState;
  api: Pick<LibraryFolderApi, 'cancel' | 'error'>;
  onClose: () => void;
}) {
  const [busy, setBusy] = useState(false);
  const [blockers, setBlockers] = useState<string[]>([]);
  const [error, setError] = useState<string | null>(null);

  const restart = async (force: boolean) => {
    setBusy(true);
    setError(null);
    try {
      const res = await window.api.libraryFolderRestart({ force });
      if (res.success) return; // The app is closing; leave the dialog up until it goes.
      if (res.blockers?.length) setBlockers(res.blockers);
      else setError(res.error ?? "The Studio couldn't restart. Close it and open it again to finish.");
    } catch {
      setError("The Studio couldn't restart. Close it and open it again to finish.");
    }
    setBusy(false);
  };

  const cancel = async () => {
    setBusy(true);
    await api.cancel();
    setBusy(false);
  };

  const problem = error ?? api.error;
  if (blockers.length > 0) {
    return (
      <>
        <DialogText>{blockers.join(', ')}. Restarting stops this work.</DialogText>
        {problem && <DialogProblem>{problem}</DialogProblem>}
        <DialogButtons>
          <Button variant="primary" size="md" disabled={busy} onClick={onClose}>Wait</Button>
          <Button variant="danger" size="md" disabled={busy} onClick={() => void restart(true)}>Restart anyway</Button>
        </DialogButtons>
      </>
    );
  }
  return (
    <>
      <DialogText>
        {change.mode === 'copy'
          ? `Your library is copied and checked. Restart the Studio to switch to ${change.to}.`
          : `Restart the Studio to switch to ${change.to}.`}
      </DialogText>
      <DialogText>If you choose Later, it switches the next time the Studio starts.</DialogText>
      {problem && <DialogProblem>{problem}</DialogProblem>}
      <DialogButtons>
        <Button variant="secondary" size="md" disabled={busy} onClick={() => void cancel()}>Cancel the change</Button>
        <Button variant="secondary" size="md" disabled={busy} onClick={onClose}>Later</Button>
        <Button variant="hero" size="md" disabled={busy} onClick={() => void restart(false)}>Restart now</Button>
      </DialogButtons>
    </>
  );
}
