import { Button } from '@shared/components';
import { useOwnCommands } from '../../../hooks/useOwnCommands';
import { OwnCommandApprovalsList } from './OwnCommandApprovalsList';

const ERROR_ID = 'own-commands-error';

/** Settings > Outside access (T36): let outside callers run a project's own
 *  render command, only in the folders listed here. Off, with an empty list,
 *  by default. Self-contained over its own IPC. */
export function OwnCommandsRow() {
  const { state, loadError, actionError, busy, reload, setEnabled, addFolder, removeFolder, removeApproval } = useOwnCommands();

  if (loadError) {
    return (
      <div className="bg-app-base rounded-[10px] p-3 border border-border flex items-center justify-between" role="alert" data-own-commands="error">
        <span className="text-[11px] text-accent-red">{loadError}</span>
        <Button variant="secondary" onClick={() => void reload()}>Try again</Button>
      </div>
    );
  }
  if (!state) {
    return (
      <div className="bg-app-base rounded-[10px] p-3 border border-border text-[11px] text-text-dim" data-own-commands="loading">
        Loading command settings…
      </div>
    );
  }

  return (
    <div className="bg-app-base rounded-[10px] p-3 border border-border flex flex-col gap-3" data-own-commands="ready">
      <div className="flex items-center justify-between gap-3">
        <div className="min-w-0">
          <label htmlFor="own-commands-on" className="text-[11px] text-text-muted mb-1 block cursor-pointer">
            Let them run a project&apos;s own render command
          </label>
          <div className="text-[10px] text-text-dim">
            Commands run with no shell, at low priority, one heavy job at a time, and only in the folders below.
          </div>
        </div>
        <input
          id="own-commands-on"
          type="checkbox"
          className="w-4 h-4 accent-accent cursor-pointer shrink-0"
          checked={state.enabled}
          aria-busy={busy || undefined}
          aria-describedby={actionError ? ERROR_ID : undefined}
          onChange={(e) => {
            if (!busy) void setEnabled(e.target.checked);
          }}
          data-own-commands-toggle
        />
      </div>

      <div className="flex flex-col gap-1.5">
        <div className="text-[11px] text-text-muted">Folders commands may run in</div>
        {state.folders.length === 0 ? (
          <div className="text-[10px] text-text-dim" data-own-commands-empty>No folders yet, so no command can run.</div>
        ) : (
          <ul className="flex flex-col gap-1" aria-label="Folders commands may run in">
            {state.folders.map((folder) => (
              <li key={folder} className="flex items-center justify-between gap-2 bg-app-surface border border-border rounded-md px-2 py-1" data-own-commands-folder>
                <span className="text-[11px] text-text-primary break-all">{folder}</span>
                <Button variant="secondary" disabled={busy} onClick={() => void removeFolder(folder)} aria-label={`Remove ${folder}`}>
                  Remove
                </Button>
              </li>
            ))}
          </ul>
        )}
        <div>
          <Button variant="secondary" disabled={busy} onClick={() => void addFolder()} data-own-commands-add>Add folder…</Button>
        </div>
      </div>

      <OwnCommandApprovalsList groups={state.approvals} busy={busy} onRemove={(id) => void removeApproval(id)} />

      {actionError && <div id={ERROR_ID} className="text-[10px] text-accent-red" role="alert">{actionError}</div>}
    </div>
  );
}
