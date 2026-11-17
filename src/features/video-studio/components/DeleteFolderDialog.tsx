import { LOOK } from './prism-look';

interface DeleteFolderDialogProps {
  folderName: string;
  videoCount: number;
  onConfirm: (deleteVideos: boolean) => void;
  onCancel: () => void;
}

export function DeleteFolderDialog({
  folderName,
  videoCount,
  onConfirm,
  onCancel,
}: DeleteFolderDialogProps) {
  return (
    <div
      className={`fixed inset-0 z-50 flex items-center justify-center ${LOOK.scrim}`}
      onClick={onCancel}
    >
      <div
        className={`p-4 w-[340px] ${LOOK.dialog}`}
        onClick={(e) => e.stopPropagation()}
      >
        <h3 className={`text-[13px] mb-2 ${LOOK.dialogTitle}`}>
          Delete &ldquo;{folderName}&rdquo;?
        </h3>
        {videoCount > 0 ? (
          <>
            <p className="text-[11px] text-text-secondary mb-3">
              This folder contains {videoCount} video{videoCount !== 1 ? 's' : ''}.
              What would you like to do with them?
            </p>
            <div className="flex flex-col gap-2">
              <button
                type="button"
                className={`h-[32px] px-3 text-[11px] text-left ${LOOK.btnQuiet}`}
                onClick={() => onConfirm(false)}
              >
                Move videos to root and delete folder
              </button>
              <button
                type="button"
                className={`h-[32px] px-3 text-[11px] text-left ${LOOK.btnDanger}`}
                onClick={() => onConfirm(true)}
              >
                Delete folder and all videos
              </button>
              <button
                type="button"
                className={`h-[28px] px-3 text-[11px] ${LOOK.btnText}`}
                onClick={onCancel}
              >
                Cancel
              </button>
            </div>
          </>
        ) : (
          <>
            <p className="text-[11px] text-text-secondary mb-3">
              This folder is empty. It will be permanently deleted.
            </p>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                className={`h-[28px] px-3 text-[11px] ${LOOK.btnGhost}`}
                onClick={onCancel}
              >
                Cancel
              </button>
              <button
                type="button"
                className={`h-[28px] px-3 text-[11px] ${LOOK.btnDanger}`}
                onClick={() => onConfirm(false)}
              >
                Delete
              </button>
            </div>
          </>
        )}
      </div>
    </div>
  );
}
