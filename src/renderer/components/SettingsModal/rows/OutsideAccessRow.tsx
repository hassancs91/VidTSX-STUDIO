import { useEffect, useState } from 'react';
import { Button } from '@shared/components';
import { useOutsideAccess } from '../../../hooks/useOutsideAccess';
import { ClaudeSetupCommand } from './ClaudeSetupCommand';

const ERROR_ID = 'outside-access-error';

/** Settings > Outside access (T28): the door, a local API on this computer
 *  for scripts and Claude Code. Off by default. Self-contained over its own IPC. */
export function OutsideAccessRow() {
  const { state, loadError, actionError, busy, token, copied, reload, setEnabled, setPort, showToken, hideToken, regenerate, copySetup } = useOutsideAccess();
  const [portText, setPortText] = useState('');

  useEffect(() => {
    if (state) setPortText(String(state.port));
  }, [state?.port]); // eslint-disable-line react-hooks/exhaustive-deps

  if (loadError) {
    return (
      <div className="bg-app-base rounded-[10px] p-3 border border-border flex items-center justify-between" role="alert" data-outside-access="error">
        <span className="text-[11px] text-accent-red">{loadError}</span>
        <Button variant="secondary" onClick={() => void reload()}>Try again</Button>
      </div>
    );
  }
  if (!state) {
    return (
      <div className="bg-app-base rounded-[10px] p-3 border border-border text-[11px] text-text-dim" data-outside-access="loading">
        Loading outside access…
      </div>
    );
  }

  const problem = actionError ?? state.problem ?? null;
  const portChanged = portText.trim() !== String(state.port);
  return (
    <div className="bg-app-base rounded-[10px] p-3 border border-border flex flex-col gap-3" data-outside-access="ready">
      <div className="flex items-center justify-between gap-3">
        <div className="min-w-0">
          <label htmlFor="outside-access-on" className="text-[11px] text-text-muted mb-1 block cursor-pointer">
            Let scripts and Claude Code on this computer send renders
          </label>
          <div className="text-[10px] text-text-dim">
            {state.running
              ? `On: listening on 127.0.0.1:${state.port} (this computer only). Every call needs the token.`
              : 'Off. Nothing listens until you turn it on.'}
          </div>
        </div>
        <input
          id="outside-access-on"
          type="checkbox"
          className="w-4 h-4 accent-accent cursor-pointer shrink-0"
          checked={state.running}
          aria-busy={busy || undefined}
          aria-invalid={problem !== null || undefined}
          aria-describedby={problem ? ERROR_ID : undefined}
          onChange={(e) => {
            if (!busy) void setEnabled(e.target.checked);
          }}
          data-outside-access-toggle
        />
      </div>

      <form
        className="flex items-end gap-2"
        onSubmit={(e) => {
          e.preventDefault();
          if (!busy && portChanged) void setPort(portText);
        }}
      >
        <div className="flex flex-col">
          <label htmlFor="outside-access-port" className="text-[11px] text-text-muted mb-1">Port</label>
          <input
            id="outside-access-port"
            inputMode="numeric"
            className="w-24 bg-app-surface border border-border rounded-md px-2 py-1 text-[12px] text-text-primary"
            value={portText}
            onChange={(e) => setPortText(e.target.value)}
            data-outside-access-port
          />
        </div>
        <Button variant="secondary" type="submit" disabled={busy || !portChanged}>Use this port</Button>
      </form>

      <div className="flex flex-col gap-2">
        <div className="text-[11px] text-text-muted">Token</div>
        {token ? (
          <code className="text-[11px] text-text-primary break-all bg-app-surface border border-border rounded-md px-2 py-1 select-all" data-outside-access-token>
            {token}
          </code>
        ) : (
          <div className="text-[10px] text-text-dim">
            {state.hasToken ? 'Hidden. Scripts send it as "Authorization: Bearer <token>".' : 'Made when you first turn the door on.'}
          </div>
        )}
        <div className="flex gap-2">
          {token ? (
            <Button variant="secondary" onClick={hideToken}>Hide</Button>
          ) : (
            <Button variant="secondary" disabled={!state.hasToken} onClick={() => void showToken()} data-outside-access-show>Show</Button>
          )}
          <Button variant="secondary" disabled={busy || !state.hasToken} onClick={() => void regenerate()} data-outside-access-regenerate>
            Make a new token
          </Button>
        </div>
        {state.hasToken && <div className="text-[10px] text-text-dim">A new token stops the old one at once.</div>}
      </div>

      <ClaudeSetupCommand
        setup={state.setupCommand}
        copied={copied}
        disabled={busy || !state.hasToken}
        onCopy={() => void copySetup()}
      />

      {problem && <div id={ERROR_ID} className="text-[10px] text-accent-red" role="alert" data-outside-access-problem>{problem}</div>}
    </div>
  );
}
