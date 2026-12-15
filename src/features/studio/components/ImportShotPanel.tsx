import { Clapperboard, Import, Package, TriangleAlert, Wand2 } from 'lucide-react';
import { CopyDetailsButton } from '@shared/components';
import { describeImportReport } from '@shared/studio/shot-import';
import type { useShotImport } from '../hooks/useShotImport';
import { LOOK } from './prism-look';

/**
 * Import panel (D14). Two thin callers over one accept path: a Creator project
 * row (the service gets that project's latest version file) and the generic
 * file picker (main opens the OS dialog). A rejected file shows the pointed
 * error, and — when the ONLY problem is the allowlist gap — "Convert for
 * Studio", which re-imports the same source through one conform pass.
 */
export function ImportShotPanel({ shotImport }: { shotImport: ReturnType<typeof useShotImport> }) {
  const { creatorProjects, listing, busy, failure, lastReport } = shotImport;

  return (
    <div
      className={`flex flex-col gap-2 p-2 ${LOOK.paneCard}`}
      data-import-shot-panel
    >
      <div className="flex items-center justify-between">
        <span className="text-[10px] text-text-muted">From Motion</span>
        <button
          onClick={() => void shotImport.importFromFile()}
          disabled={busy}
          data-import-shot-file
          title="Pick a .tsx file on this computer"
          className="flex items-center gap-1 px-1.5 h-[20px] rounded-[6px] text-[10px] text-text-secondary hover:bg-app-hover hover:text-text-primary transition-colors disabled:opacity-50"
        >
          <Import size={11} strokeWidth={1.5} />
          Import .tsx file…
        </button>
      </div>

      {listing ? (
        <div className="text-[10px] text-text-dim px-1">Looking for Motion projects…</div>
      ) : creatorProjects && creatorProjects.length > 0 ? (
        <div className="flex flex-col gap-1 max-h-[168px] overflow-y-auto">
          {creatorProjects.map((project) => (
            <button
              key={project.id}
              onClick={() => void shotImport.importFromCreator(project)}
              disabled={busy}
              data-creator-project={project.id}
              title={`${project.filePath}\n\nImport v${project.latestVersion} as a shot`}
              className={`flex items-center gap-2 px-1.5 py-[5px] rounded-[7px] border border-border-input bg-app-base hover:border-border-hover hover:bg-app-raise transition-colors text-left disabled:opacity-50 ${LOOK.focusInset}`}
            >
              <Clapperboard size={12} strokeWidth={1.5} className="text-text-ghost shrink-0" />
              <span className="flex-1 min-w-0 text-[10px] text-text-primary truncate">{project.name}</span>
              <span className="text-[9px] text-text-dim shrink-0">
                v{project.latestVersion} · {new Date(project.updatedAt).toLocaleDateString()}
              </span>
            </button>
          ))}
        </div>
      ) : (
        <div className="text-[10px] text-text-dim px-1">
          No Motion projects yet. Make one on the Motion screen, or import a .tsx file.
        </div>
      )}

      {lastReport && !failure && (
        <div
          className="flex items-start gap-1.5 p-1.5 rounded-[7px] border border-border-input bg-app-base"
          data-import-shot-report
        >
          <Package size={11} strokeWidth={1.75} className="text-accent-green shrink-0 mt-px" />
          <span className="text-[10px] text-text-secondary leading-snug">{describeImportReport(lastReport)}</span>
        </div>
      )}

      {failure && (
        <div
          className="flex flex-col gap-1.5 p-1.5 rounded-[7px] border border-accent-red/25 bg-accent-red/[0.07]"
          data-import-shot-error
        >
          <div className="flex items-start gap-1.5">
            <TriangleAlert size={11} strokeWidth={1.75} className="text-accent-red shrink-0 mt-px" />
            <span className="flex-1 min-w-0 text-[10px] text-text-secondary leading-snug break-words">{failure.message}</span>
            <CopyDetailsButton details={failure.details ?? failure.message} />
          </div>
          {failure.conformable && (
            <div className="flex justify-end">
              <button
                onClick={() => void shotImport.convertForStudio()}
                disabled={busy}
                data-convert-for-studio
                title="One AI pass inlines the unsupported imports; the untouched original is kept as original.tsx"
                className={`flex items-center gap-1 px-1.5 h-[20px] text-[10px] disabled:opacity-50 ${LOOK.btnGhost}`}
              >
                <Wand2 size={11} strokeWidth={1.5} />
                Convert for Studio
              </button>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
