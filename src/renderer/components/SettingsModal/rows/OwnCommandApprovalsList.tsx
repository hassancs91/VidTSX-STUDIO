import { Button } from '@shared/components';
import type { OwnCommandApprovalGroup } from '@shared/ipc/types';

interface Props {
  groups: OwnCommandApprovalGroup[];
  busy: boolean;
  onRemove: (id: string) => void;
}

/** Settings > Outside access (T37): the commands approved once, by folder.
 *  Removing one makes the next submit of that command ask again. */
export function OwnCommandApprovalsList({ groups, busy, onRemove }: Props) {
  return (
    <div className="flex flex-col gap-1.5" data-own-commands-approvals>
      <div className="text-[11px] text-text-muted">Approved commands</div>
      {groups.length === 0 ? (
        <div className="text-[10px] text-text-dim" data-own-commands-approvals-empty>
          None yet. A new command asks for your approval the first time it is sent.
        </div>
      ) : (
        groups.map((group) => (
          <div key={group.folder} className="flex flex-col gap-1">
            <div className="text-[10px] text-text-dim break-all">{group.folder}</div>
            <ul className="flex flex-col gap-1" aria-label={`Approved commands in ${group.folder}`}>
              {group.approvals.map((a) => (
                <li key={a.id} className="flex items-center justify-between gap-2 bg-app-surface border border-border rounded-md px-2 py-1" data-own-commands-approval={a.id}>
                  <span className="min-w-0 text-[11px] text-text-primary break-all">
                    <span className="font-mono">{a.command}</span>
                    <span className="text-[10px] text-text-dim">{a.exact ? ' (exactly this)' : ' (any arguments after it)'}</span>
                  </span>
                  <Button variant="secondary" disabled={busy} onClick={() => onRemove(a.id)} aria-label={`Remove approval of ${a.command}`}>
                    Remove
                  </Button>
                </li>
              ))}
            </ul>
          </div>
        ))
      )}
    </div>
  );
}
