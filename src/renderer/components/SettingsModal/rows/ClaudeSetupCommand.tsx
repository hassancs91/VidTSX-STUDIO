import { Button } from '@shared/components';
import type { DoorState } from '@shared/ipc/types';

const NOTE_ID = 'claude-setup-note';

/** Settings > Outside access (T34): copies the one command that registers the
 *  door's MCP server with Claude Code. After a new token or port the copied
 *  command no longer works, and this says it must be copied again. */
export function ClaudeSetupCommand({ setup, copied, disabled, onCopy }: { setup: DoorState['setupCommand']; copied: boolean; disabled: boolean; onCopy: () => void }) {
  const stale = setup === 'stale';
  const note = stale
    ? 'The token or port changed, so the command you copied before no longer works. Copy the setup command again and run it in a terminal.'
    : copied
      ? 'Copied. Paste it in a terminal and run it once; every Claude Code session then has the VidTSX render tools.'
      : 'Run it once in a terminal so Claude Code can submit, follow and cancel renders here. It contains the token.';
  return (
    <div className="flex flex-col gap-2" data-claude-setup={setup}>
      <div className="text-[11px] text-text-muted">Claude Code</div>
      <div>
        <Button variant="secondary" disabled={disabled} aria-describedby={NOTE_ID} onClick={onCopy} data-claude-setup-copy>
          {stale ? 'Copy the setup command again' : 'Copy the Claude Code setup command'}
        </Button>
      </div>
      <div id={NOTE_ID} className={`text-[10px] ${stale ? 'text-accent-amber' : 'text-text-dim'}`} role={stale ? 'status' : undefined} data-claude-setup-note>
        {note}
      </div>
    </div>
  );
}
