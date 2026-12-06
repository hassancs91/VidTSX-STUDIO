import type { ModelLicence } from '@shared/model-library/licence';
import { useState } from 'react';
import { Settings2 } from 'lucide-react';
import { Panel, StatusBadge } from '@shared/components';
import type { InstalledModelIpc, UnrecognizedFileIpc } from '@shared/ipc/types';
import type { ModelIssue } from '@shared/model-library/types';
import type { ModelDownloadStatus } from '../hooks/useImageLibrary';
import { incompleteFileRow, installedStatusLabel, missingCompanionRow } from '../services/model-row-labels';
import { DownloadCell } from './DownloadCell';
import { FamilyBadge } from './FamilyBadge';
import { LicenceLine } from './LicenceLine';
import { FitBadge } from './FitBadge';
import { FitRefusalNote } from './FitRefusalNote';
import { ROW_BUTTON } from './row-button';

function formatBytes(bytes: number): string {
  if (bytes >= 1_000_000_000) return `${(bytes / 1_000_000_000).toFixed(1)} GB`;
  if (bytes >= 1_000_000) return `${(bytes / 1_000_000).toFixed(0)} MB`;
  return `${(bytes / 1_000).toFixed(0)} KB`;
}

function usageLabel(lastUsedAt: string | null, useCount: number): string {
  if (!lastUsedAt || useCount === 0) return 'Never used';
  const date = new Date(lastUsedAt);
  const day = Number.isNaN(date.getTime()) ? '' : date.toLocaleDateString();
  return `Used ${useCount}× · ${day}`;
}

function incompleteFiles(issues: ModelIssue[]): Extract<ModelIssue, { code: 'incomplete-file' }>[] {
  return issues.filter((i): i is Extract<ModelIssue, { code: 'incomplete-file' }> => i.code === 'incomplete-file');
}

function missingCompanions(issues: ModelIssue[]): Extract<ModelIssue, { code: 'missing-companion' }>[] {
  return issues.filter((i): i is Extract<ModelIssue, { code: 'missing-companion' }> => i.code === 'missing-companion');
}

interface InstalledModelsListProps {
  installed: InstalledModelIpc[];
  unrecognized: UnrecognizedFileIpc[];
  activeModelId: string | null;
  /** Omit to hide the "Use" action (categories without a runner yet). */
  onUse?: (modelId: string) => void;
  onDelete: (modelId: string) => void;
  onReveal: () => void;
  /** Omit to hide the "Set up" action (categories without custom imports). */
  onSetup?: (filePath: string, fileName: string) => void;
  /** Opens the per-model parameters dialog (image models carry a `paramSchema`). Omit to hide the gear. */
  onParams?: (model: InstalledModelIpc) => void;
  /** Which models have a saved parameter override (highlights the gear). */
  hasParams?: (modelId: string) => boolean;
  onOpenExternal: (url: string) => void;
  /** Active companion downloads, keyed by model id. Omit to disable one-click companion download. */
  downloads?: Record<string, ModelDownloadStatus>;
  /** One-click download of a model's missing companion files. Omit to hide the "Download files" action. */
  onDownloadCompanions?: (modelId: string) => void;
  /** The message of a failed companion download, keyed by model id; shown under that row. */
  rowErrors?: Record<string, string>;
  /** Licence by catalogue model id (`licencesByModelId(scan.profiles)`); a custom model has none. */
  licences?: Record<string, ModelLicence>;
  onPauseDownload?: (modelId: string) => void;
  onResumeDownload?: (modelId: string) => void;
  onCancelDownload?: (modelId: string) => void;
}

function InstalledRow({
  model,
  active,
  download,
  error,
  licence,
  onUse,
  onDelete,
  onReveal,
  onParams,
  tuned,
  onOpenExternal,
  onDownloadCompanions,
  onPauseDownload,
  onResumeDownload,
  onCancelDownload,
}: {
  model: InstalledModelIpc;
  active: boolean;
  download?: ModelDownloadStatus;
  error?: string;
  licence?: ModelLicence;
  onUse?: (id: string) => void;
  onDelete: (id: string) => void;
  onReveal: () => void;
  onParams?: (model: InstalledModelIpc) => void;
  tuned?: boolean;
  onOpenExternal: (url: string) => void;
  onDownloadCompanions?: (id: string) => void;
  onPauseDownload?: (id: string) => void;
  onResumeDownload?: (id: string) => void;
  onCancelDownload?: (id: string) => void;
}) {
  const [confirming, setConfirming] = useState(false);
  const companions = missingCompanions(model.issues);
  const incomplete = incompleteFiles(model.issues);
  const downloading = download !== undefined;
  // T81: under a hard floor the row says so instead of "Ready", and offers no "Use".
  const refused = Boolean(model.fit?.refused);
  const usable = model.ready && !refused;

  return (
    <div className="px-3 py-2 border-b border-border last:border-b-0">
      <div className="flex items-center gap-2">
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-1.5">
            <span className="text-[12px] text-text-secondary truncate">{model.name}</span>
            <FamilyBadge family={model.family} />
            <FitBadge fit={model.fit} />
            {active && <StatusBadge tone="accent">Active</StatusBadge>}
          </div>
          <div className="text-[9px] text-text-dim font-mono truncate">
            {formatBytes(model.sizeBytes)} · {usageLabel(model.lastUsedAt, model.useCount)}
          </div>
          <FitRefusalNote fit={model.fit} />
          <LicenceLine licence={licence} onOpenExternal={onOpenExternal} />
        </div>

        {downloading ? (
          <DownloadCell
            status={download}
            onPause={() => onPauseDownload?.(model.id)}
            onResume={() => onResumeDownload?.(model.id)}
            onCancel={() => onCancelDownload?.(model.id)}
          />
        ) : (
          <>
            {/* Status */}
            <span className={`text-[10px] whitespace-nowrap ${refused ? 'text-accent-red' : model.ready ? 'text-accent-green' : 'text-accent-amber'}`}>
              {refused ? "Can't run here" : installedStatusLabel(model.ready, incomplete.length, companions.length)}
            </span>

            {/* Actions */}
            <div className="flex items-center gap-1.5">
              {(companions.length > 0 || incomplete.length > 0) && onDownloadCompanions && !refused && (
                <button data-download-companions={model.id} onClick={() => onDownloadCompanions(model.id)} className={`px-1.5 h-[22px] text-[9px] ${ROW_BUTTON.main}`} title="Download the missing or incomplete files so this model is ready to use">{incomplete.length > 0 ? 'Download again' : 'Download files'}</button>
              )}
              {usable && !active && onUse && (
                <button onClick={() => onUse(model.id)} className={`px-1.5 h-[22px] text-[9px] ${ROW_BUTTON.main}`} title="Set as active model">Use</button>
              )}
              {onParams && model.paramSchema && (
                <button
                  onClick={() => onParams(model)}
                  className={`relative flex items-center justify-center w-[22px] h-[22px] rounded hover:bg-app-hover ${tuned ? 'text-accent-light' : 'text-text-dim hover:text-text-secondary'}`}
                  title={tuned ? 'Generation parameters (customized)' : 'Generation parameters'}
                  aria-label={`Parameters for ${model.name}`}
                  type="button"
                >
                  <Settings2 size={12} strokeWidth={2} />
                  {tuned && <span className="absolute top-[3px] right-[3px] w-[5px] h-[5px] rounded-full bg-accent" />}
                </button>
              )}
              <button onClick={onReveal} className={`px-1.5 h-[22px] text-[9px] ${ROW_BUTTON.outline}`} title="Open models folder">Reveal</button>
              {confirming ? (
                <button onClick={() => onDelete(model.id)} className={`px-1.5 h-[22px] text-[9px] ${ROW_BUTTON.confirmRemove}`} title="Deletes the file from disk">Confirm delete</button>
              ) : (
                <button onClick={() => setConfirming(true)} onBlur={() => setConfirming(false)} className={`px-1.5 h-[22px] text-[9px] ${ROW_BUTTON.remove}`} title="Delete file from disk">Delete</button>
              )}
            </div>
          </>
        )}
      </div>

      {/* A failed "Download files" says why, on the row it belongs to */}
      {!downloading && error && (
        <div data-companions-error role="alert" className="mt-1.5 pl-1 text-[10px] text-accent-red break-words">
          {error}
        </div>
      )}

      {/* Cut-off files (T84) — hidden while downloading */}
      {!downloading && incomplete.map((issue) => incompleteFileRow(issue)).map((row) => (
        <div key={row.key} data-incomplete-file={row.fileName} className="mt-1.5 pl-1 text-[10px] text-text-dim break-words">
          <span className="text-accent-amber">Incomplete {row.label}:</span> <span className="font-mono">{row.fileName}</span> · {row.detail}
        </div>
      ))}

      {/* Missing companion detail — hidden while downloading */}
      {!downloading && companions.length > 0 && (
        <div className="mt-1.5 pl-1 flex flex-col gap-0.5">
          {companions.map((c) => ({ c, row: missingCompanionRow(c) })).map(({ c, row }) => (
            <div key={row.key} className="flex items-center gap-2 text-[10px] text-text-dim" data-missing-companion={c.kind}>
              <span className="shrink-0 text-accent-amber">Missing {row.label}:</span>
              <span className="font-mono">{row.fileName}</span>
              {row.folder && (
                <span className="min-w-0 truncate" title={row.folder}>
                  in <span className="font-mono">{row.folder}</span>
                </span>
              )}
              {c.sourceUrl && (
                <button onClick={() => onOpenExternal(c.sourceUrl!)} className="text-accent-light hover:underline">Get ↗</button>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

export function InstalledModelsList({
  installed,
  unrecognized,
  activeModelId,
  onUse,
  onDelete,
  onReveal,
  onSetup,
  onParams,
  hasParams,
  onOpenExternal,
  downloads,
  rowErrors,
  licences,
  onDownloadCompanions,
  onPauseDownload,
  onResumeDownload,
  onCancelDownload,
}: InstalledModelsListProps) {
  const isEmpty = installed.length === 0 && unrecognized.length === 0;

  return (
    <Panel>
      <div className="px-3 h-[32px] flex items-center text-[11px] font-medium text-text-muted" style={{ borderBottom: '0.5px solid var(--color-border)' }}>
        Installed
      </div>

      {isEmpty ? (
        <div className="p-6 text-center">
          <div className="text-[12px] text-text-muted">No models installed yet</div>
          <div className="text-[11px] text-text-dim mt-1">
            Download one from the list below, or use <span className="text-text-secondary">Import…</span> for
            a model file you already have.
          </div>
        </div>
      ) : (
        <>
          {installed.map((m) => (
            <InstalledRow
              key={m.id}
              model={m}
              active={activeModelId === m.id}
              download={downloads?.[m.id]}
              error={rowErrors?.[m.id]}
              licence={licences?.[m.id]}
              onUse={onUse}
              onDelete={onDelete}
              onReveal={onReveal}
              onParams={onParams}
              tuned={hasParams?.(m.id)}
              onOpenExternal={onOpenExternal}
              onDownloadCompanions={onDownloadCompanions}
              onPauseDownload={onPauseDownload}
              onResumeDownload={onResumeDownload}
              onCancelDownload={onCancelDownload}
            />
          ))}

          {unrecognized.map((u) => (
            <div key={u.filePath} className="px-3 py-2 border-b border-border last:border-b-0 flex items-center gap-2">
              <div className="min-w-0 flex-1">
                <div className="text-[12px] text-text-secondary truncate">{u.fileName}</div>
                <div className="text-[9px] text-text-dim font-mono">{formatBytes(u.sizeBytes)} · unrecognized</div>
              </div>
              {onSetup && (
                <button
                  onClick={() => onSetup(u.filePath, u.fileName)}
                  className={`px-2 h-[24px] text-[10px] ${ROW_BUTTON.main}`}
                >
                  Set up
                </button>
              )}
            </div>
          ))}
        </>
      )}
    </Panel>
  );
}
