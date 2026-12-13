import { useState } from 'react';
import { Button, TextInput } from '@shared/components';
import type { LibrarySwitchMode } from '@shared/types/library-folder';
import { useFolderCheck } from '../../hooks/useFolderCheck';
import { adviceFor, type FolderChoice } from '../../services/library-folder-text';
import { DialogButtons, DialogProblem, DialogText } from './FolderDialogShell';

/** Choose a folder, read what will happen, and start. */
export function ChooseFolderStep({ defaultRoot, toDefault, error, onStart, onClose }: {
  defaultRoot: string;
  toDefault: boolean;
  error: string | null;
  onStart: (path: string | null, mode: LibrarySwitchMode) => Promise<unknown>;
  onClose: () => void;
}) {
  const [typed, setTyped] = useState('');
  const [busy, setBusy] = useState(false);
  const path = toDefault ? null : typed;
  const { check, checking, error: checkError, create } = useFolderCheck(path);
  const advice = check ? adviceFor(check, toDefault) : null;
  const problem = error ?? checkError ?? advice?.problem;

  const browse = async () => {
    const picked = await window.api.libraryFolderPick();
    if (picked.path) setTyped(picked.path);
  };

  const choose = async (choice: FolderChoice) => {
    setBusy(true);
    try {
      if (choice.action === 'create') await create();
      else await onStart(path === null ? null : (check?.path ?? path), choice.action);
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
      {toDefault ? (
        <DialogText>{defaultRoot}</DialogText>
      ) : (
        <div className="flex flex-col gap-1">
          <label htmlFor="library-folder-path" className="text-[11px] text-text-muted">Folder</label>
          <div className="flex gap-2">
            <TextInput
              id="library-folder-path"
              size="md"
              className="min-w-0 flex-1"
              placeholder="D:\My library"
              spellCheck={false}
              value={typed}
              onChange={(e) => setTyped(e.target.value)}
            />
            <Button variant="secondary" onClick={() => void browse()}>Browse</Button>
          </div>
        </div>
      )}
      <div role="status" className="flex flex-col gap-2" data-library-folder-advice={check?.kind ?? ''}>
        {checking && <DialogText>Checking the folder.</DialogText>}
        {advice?.lines.map((line) => <DialogText key={line}>{line}</DialogText>)}
      </div>
      {problem && <DialogProblem>{problem}</DialogProblem>}
      <DialogButtons>
        <Button variant="secondary" size="md" onClick={onClose}>Cancel</Button>
        {advice?.choices.map((choice) => (
          <Button
            key={choice.label}
            variant={choice.main ? 'hero' : 'secondary'}
            size="md"
            disabled={busy || checking}
            onClick={() => void choose(choice)}
          >
            {choice.label}
          </Button>
        ))}
      </DialogButtons>
    </>
  );
}
