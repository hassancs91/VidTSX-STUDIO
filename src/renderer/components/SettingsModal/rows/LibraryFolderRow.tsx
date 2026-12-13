import { useState } from 'react';
import { Button } from '@shared/components';
import { useLibraryFolder } from '../../../hooks/useLibraryFolder';
import { requestLibraryFolder } from '../../../services/library-folder-request';
import { changeText } from '../../../services/library-folder-text';

/** "Library folder" in Settings > General: where the asset library is, and the way to move it. */
export function LibraryFolderRow() {
  const { state, error } = useLibraryFolder();
  const [openError, setOpenError] = useState<string | null>(null);
  const problem = openError ?? error ?? (state?.missing ? "This folder can't be found. Connect its drive, or choose another folder." : null);

  const openFolder = async () => {
    setOpenError(null);
    try {
      const res = await window.api.libraryFolderOpen();
      if (!res.success) setOpenError(res.error ?? "The folder couldn't be opened.");
    } catch {
      setOpenError("The folder couldn't be opened.");
    }
  };

  return (
    <div className="bg-app-base rounded-[10px] p-3 border border-border" data-library-folder-row>
      <div className="flex flex-col gap-2">
        <div className="min-w-0">
          <div className="text-[11px] text-text-muted mb-1">Library folder</div>
          <div className="break-all font-mono text-[12px] text-text-secondary" data-library-folder-path>
            {state ? state.root : 'Loading...'}
          </div>
          <div className="text-[11px] text-text-muted mt-1">Where Assets, brands and presets are kept.</div>
          {state?.change && (
            <div role="status" className="break-words text-[11px] text-text-secondary mt-1" data-library-folder-change>
              {changeText(state.change)}
            </div>
          )}
          {problem && <div role="alert" className="text-[11px] text-accent-red mt-1">{problem}</div>}
        </div>
        <div className="flex flex-wrap gap-2">
          <Button variant="secondary" disabled={!state} onClick={() => requestLibraryFolder('choose')}>
            {state?.change ? 'Show the change' : 'Change'}
          </Button>
          <Button variant="secondary" disabled={!state || state.missing} onClick={() => void openFolder()}>Open folder</Button>
          {state && !state.isDefault && !state.change && (
            <Button variant="secondary" onClick={() => requestLibraryFolder('default')}>Use default</Button>
          )}
        </div>
      </div>
    </div>
  );
}
