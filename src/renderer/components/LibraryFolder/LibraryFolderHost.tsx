import { useEffect, useState } from 'react';
import { Button } from '@shared/components';
import { useToast } from '../../contexts/ToastContext';
import { useLibraryFolder } from '../../hooks/useLibraryFolder';
import {
  LIBRARY_FOLDER_REQUEST_EVENT,
  type LibraryFolderRequestDetail,
} from '../../services/library-folder-request';
import { missingText } from '../../services/library-folder-text';
import { ChangeStep } from './ChangeStep';
import { ChooseFolderStep } from './ChooseFolderStep';
import { DialogButtons, DialogProblem, DialogText, FolderDialogShell } from './FolderDialogShell';

/**
 * The library folder dialogs, mounted once at the app root: the one Settings
 * and Assets open, the message for a missing folder, and how the last change went.
 */
export function LibraryFolderHost() {
  const api = useLibraryFolder();
  const { state, outcomeSeen, clearError } = api;
  const { showToast } = useToast();
  const [open, setOpen] = useState<LibraryFolderRequestDetail['target'] | null>(null);
  const [missingClosed, setMissingClosed] = useState(false);

  useEffect(() => {
    const onRequest = (e: Event) => {
      clearError();
      setOpen((e as CustomEvent<LibraryFolderRequestDetail>).detail.target);
    };
    window.addEventListener(LIBRARY_FOLDER_REQUEST_EVENT, onRequest);
    return () => window.removeEventListener(LIBRARY_FOLDER_REQUEST_EVENT, onRequest);
  }, [clearError]);

  // Closing the message holds until the folder has been back once.
  const missing = state?.missing === true;
  useEffect(() => {
    if (!missing) setMissingClosed(false);
  }, [missing]);

  const outcome = state?.outcome ?? null;
  const switchedTo = outcome?.ok ? outcome.to : null;
  useEffect(() => {
    if (switchedTo === null) return;
    showToast(`Your library is now in ${switchedTo}.`, 'success');
    void outcomeSeen();
  }, [switchedTo, showToast, outcomeSeen]);

  if (!state) return null;

  if (open) {
    const close = () => setOpen(null);
    return (
      <FolderDialogShell
        key={state.change?.status ?? open}
        title={open === 'default' && !state.change ? 'Use the default library folder' : 'Library folder'}
        onClose={close}
        testId={state.change?.status ?? 'choose'}
      >
        {state.change ? (
          <ChangeStep change={state.change} api={api} onClose={close} />
        ) : (
          <ChooseFolderStep defaultRoot={state.defaultRoot} toDefault={open === 'default'} error={api.error} onStart={api.startSwitch} onClose={close} />
        )}
      </FolderDialogShell>
    );
  }

  if (outcome && !outcome.ok) {
    const seen = () => void outcomeSeen();
    return (
      <FolderDialogShell title="The library folder wasn't changed" onClose={seen} testId="failed">
        <DialogProblem>{outcome.error}</DialogProblem>
        <DialogText>The Studio still uses {state.root}.</DialogText>
        <DialogButtons>
          <Button variant="secondary" size="md" onClick={seen}>Close</Button>
          {state.change && (
            <Button variant="primary" size="md" onClick={() => { seen(); setOpen('choose'); }}>Show the copy</Button>
          )}
        </DialogButtons>
      </FolderDialogShell>
    );
  }

  const text = missingText(state);
  if (!text || missingClosed) return null;
  return (
    <FolderDialogShell title={text.title} onClose={() => setMissingClosed(true)} testId="missing">
      <DialogText>{text.detail}</DialogText>
      {api.error && <DialogProblem>{api.error}</DialogProblem>}
      <DialogButtons>
        <Button variant="secondary" size="md" onClick={() => setMissingClosed(true)}>Close</Button>
        <Button variant="secondary" size="md" onClick={() => setOpen('choose')}>Choose another folder</Button>
        <Button variant="hero" size="md" onClick={() => void api.refresh()}>Try again</Button>
      </DialogButtons>
    </FolderDialogShell>
  );
}
