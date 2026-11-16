import { useState, useCallback } from 'react';
import { LOOK } from './prism-look';

interface CreateFolderDialogProps {
  onConfirm: (name: string) => void;
  onCancel: () => void;
}

export function CreateFolderDialog({ onConfirm, onCancel }: CreateFolderDialogProps) {
  const [name, setName] = useState('');

  const handleSubmit = useCallback(() => {
    const trimmed = name.trim();
    if (trimmed) {
      onConfirm(trimmed);
    }
  }, [name, onConfirm]);

  const handleKeyDown = useCallback(
    (e: React.KeyboardEvent) => {
      if (e.key === 'Enter') {
        handleSubmit();
      } else if (e.key === 'Escape') {
        onCancel();
      }
    },
    [handleSubmit, onCancel],
  );

  return (
    <div
      className={`fixed inset-0 z-50 flex items-center justify-center ${LOOK.scrim}`}
      onClick={onCancel}
    >
      <div
        className={`p-4 w-[300px] ${LOOK.dialog}`}
        onClick={(e) => e.stopPropagation()}
      >
        <h3 className={`text-[13px] mb-3 ${LOOK.dialogTitle}`}>New Folder</h3>
        <input
          type="text"
          value={name}
          onChange={(e) => setName(e.target.value)}
          onKeyDown={handleKeyDown}
          placeholder="Folder name..."
          className={`w-full h-[32px] px-2.5 text-[12px] ${LOOK.field}`}
          autoFocus
        />
        <div className="flex justify-end gap-2 mt-3">
          <button
            type="button"
            className={`h-[28px] px-3 text-[11px] ${LOOK.btnGhost}`}
            onClick={onCancel}
          >
            Cancel
          </button>
          <button
            type="button"
            className={`h-[28px] px-3 text-[11px] ${LOOK.btnHero}`}
            onClick={handleSubmit}
            disabled={!name.trim()}
          >
            Create
          </button>
        </div>
      </div>
    </div>
  );
}
