import { useState } from 'react';
import { Modal } from '@shared/components';
import type { LicenceStep } from '../services/licence-gate';
import { ROW_BUTTON } from './row-button';

interface LicencePromptProps {
  /** The open step of `useLicenceGate()`; null renders nothing. */
  step: LicenceStep | null;
  onAccept: () => void;
  /** Cancel, the close button and Escape: nothing is stored. */
  onCancel: () => void;
  onOpenExternal: (url: string) => void;
}

type PromptBodyProps = Omit<LicencePromptProps, 'step'> & { step: LicenceStep };

function PromptBody({ step, onAccept, onCancel, onOpenExternal }: PromptBodyProps) {
  const [confirmed, setConfirmed] = useState(false);
  const isDialog = step.kind === 'non-commercial-dialog';
  const canAccept = !isDialog || confirmed;

  return (
    <div
      className="flex w-[400px] max-w-full flex-col gap-3"
      data-licence-ack={isDialog ? undefined : step.licence.id}
      data-licence-nc-dialog={isDialog ? step.licence.id : undefined}
    >
      <p className="text-[12px] leading-[1.5] text-text-secondary">{step.lead}</p>
      {step.note && (
        <p className="text-[11px] leading-[1.5] text-text-muted" data-licence-note>
          {step.note}
        </p>
      )}
      <div>
        <button
          type="button"
          onClick={() => onOpenExternal(step.licence.url)}
          className="text-[11px] text-accent-light hover:underline"
          title={step.licence.url}
          data-licence-link
        >
          {step.linkLabel} ↗
        </button>
      </div>
      {step.checkboxLabel && (
        <label className="flex cursor-pointer items-start gap-2 text-[11px] text-text-secondary">
          <input
            type="checkbox"
            checked={confirmed}
            onChange={(e) => setConfirmed(e.target.checked)}
            className="mt-[2px]"
            data-licence-confirm
          />
          <span>{step.checkboxLabel}</span>
        </label>
      )}
      {step.error && (
        <p className="text-[11px] text-accent-red" role="alert">
          {step.error}
        </p>
      )}
      <div className="flex justify-end gap-2 pt-1">
        <button
          type="button"
          onClick={onCancel}
          className={`h-[28px] px-3 text-[11px] ${ROW_BUTTON.outline}`}
          data-licence-cancel
        >
          {step.cancelLabel}
        </button>
        <button
          type="button"
          onClick={onAccept}
          disabled={!canAccept}
          className={`h-[28px] px-3 text-[11px] ${canAccept ? ROW_BUTTON.main : ROW_BUTTON.disabled}`}
          data-licence-accept
        >
          {step.acceptLabel}
        </button>
      </div>
    </div>
  );
}

/**
 * The licence step in front of a download (plan L2): the one-click confirm of
 * a conditional licence, or the non-commercial dialog whose box enables
 * "Download". Keyed by licence id so a second step starts with its box clear.
 */
export function LicencePrompt({ step, onAccept, onCancel, onOpenExternal }: LicencePromptProps) {
  if (!step) return null;
  return (
    <Modal isOpen onClose={onCancel} title={step.title}>
      <PromptBody
        key={`${step.kind}:${step.licence.id}`}
        step={step}
        onAccept={onAccept}
        onCancel={onCancel}
        onOpenExternal={onOpenExternal}
      />
    </Modal>
  );
}
