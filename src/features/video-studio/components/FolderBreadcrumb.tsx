import { LOOK } from './prism-look';

interface FolderBreadcrumbProps {
  folderName: string;
  onNavigateRoot: () => void;
}

export function FolderBreadcrumb({ folderName, onNavigateRoot }: FolderBreadcrumbProps) {
  return (
    <div className="flex items-center gap-1 text-[12px]">
      <button
        type="button"
        className={LOOK.crumbRoot}
        onClick={onNavigateRoot}
      >
        All Videos
      </button>
      <span className={LOOK.crumbSlash}>/</span>
      <span className={`truncate max-w-[150px] ${LOOK.crumbName}`}>
        {folderName}
      </span>
    </div>
  );
}
