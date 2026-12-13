import { Button } from '@shared/components';
import { requestLibraryFolder } from '../../services/library-folder-request';

/** In place of the files on the Assets screen while the library folder can't be found. */
export function LibraryMissingPanel({ title, detail, onRetry }: { title: string; detail: string; onRetry: () => void }) {
  return (
    <div className="flex h-full flex-col items-center justify-center gap-3 bg-app-base p-8 text-center" data-library-missing>
      <h1 className="text-[14px] text-text-primary">{title}</h1>
      <p className="max-w-[420px] break-words text-[12px] text-text-secondary">{detail}</p>
      <div className="flex gap-2">
        <Button variant="secondary" size="md" onClick={() => requestLibraryFolder('choose')}>Choose another folder</Button>
        <Button variant="primary" size="md" onClick={onRetry}>Try again</Button>
      </div>
    </div>
  );
}
