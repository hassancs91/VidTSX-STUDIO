import { Button, Modal } from '@shared/components';
import type { PackItemRemoveConfirm } from '../services/pack-item-remove';

interface Props {
  /** The row's kind: what tests and CDP drivers look for. */
  kind: string;
  /** Title, text and button labels, from `packItemRemoveConfirm`. */
  confirm: PackItemRemoveConfirm;
  /** The removal is running. */
  busy: boolean;
  onConfirm: () => void;
  onCancel: () => void;
}

/** The question before one installed transition or filter is removed (B-inv-9). */
export function RemovePackItemDialog({ kind, confirm, busy, onConfirm, onCancel }: Props) {
  return (
    <Modal isOpen onClose={onCancel} title={confirm.title}>
      <div className="p-4 max-w-[400px] space-y-3" data-pack-item-remove-dialog={kind}>
        <p className="text-[12px] text-text-secondary">{confirm.text}</p>
        <div className="flex items-center justify-end gap-2">
          <Button variant="secondary" onClick={onCancel} disabled={busy} data-pack-item-remove-cancel>
            {confirm.cancelLabel}
          </Button>
          <Button variant="danger" onClick={onConfirm} disabled={busy} data-pack-item-remove-confirm>
            {confirm.confirmLabel}
          </Button>
        </div>
      </div>
    </Modal>
  );
}
