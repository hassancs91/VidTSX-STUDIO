import { useEffect, useRef, useState } from 'react';
import { Button } from '@shared/components/Button';
import type { OwnCommandAsk } from '@shared/ipc/types';
import { useCommandAsks } from '../hooks/useCommandAsks';
import { useCommandApprovalActions } from '../hooks/useCommandApprovalActions';
import { useShownAsk } from '../hooks/useShownAsk';
import { usePromptFocus } from '../hooks/usePromptFocus';
import { askAnnouncement } from '../services/shown-ask';

const time = (ms: number) => new Date(ms).toLocaleString([], { weekday: 'short', hour: '2-digit', minute: '2-digit' });

/** The app-wide ask (T37, D9): a command new for its folder waits until the
 *  user says yes or no here (or on its Queue row). Shown on every screen;
 *  a tray notification's click brings the window back with it focused.
 *  The shown ask is held by job id (T132): one that goes away says so, and
 *  Approve is held for a moment whenever the shown command changes. */
export function CommandApprovalPrompt() {
  const { asks: all, loadState, reload, openedJobId } = useCommandAsks();
  // "Later" tucks the asks shown away (their Queue rows still ask); a new ask
  // or a notification's click shows the prompt again.
  const [later, setLater] = useState<ReadonlySet<string>>(new Set());
  const tucked = all.every((a) => later.has(a.jobId) && a.jobId !== openedJobId);
  // A new ask brings every ask back.
  useEffect(() => {
    if (later.size > 0 && !tucked) setLater(new Set());
  }, [later, tucked]);
  const asks = tucked ? [] : all;
  const { busy, error, approve, deny } = useCommandApprovalActions(() => void reload());
  const shown = useShownAsk(asks);
  const { show } = shown;
  const boxRef = useRef<HTMLElement>(null);

  // A notification's click opens its own ask, focused once Approve is live.
  const [focusFor, setFocusFor] = useState<string | null>(null);
  const handled = useRef<string | null>(null);
  useEffect(() => {
    if (!openedJobId || handled.current === openedJobId || !asks.some((a) => a.jobId === openedJobId)) return;
    handled.current = openedJobId;
    show(openedJobId);
    setFocusFor(openedJobId);
  }, [openedJobId, asks, show]);
  const shownId = shown.ask?.jobId ?? null;
  useEffect(() => {
    if (focusFor === null || focusFor !== shownId || shown.held) return;
    setFocusFor(null);
    boxRef.current?.querySelector<HTMLButtonElement>('[data-command-approve]')?.focus();
  }, [focusFor, shownId, shown.held]);

  const focus = usePromptFocus(boxRef, shown.gone);
  // Read out politely whenever the number waiting changes; never takes focus (T134).
  const announce = <p className="sr-only" aria-live="polite" data-command-ask-announce>{askAnnouncement(asks.length)}</p>;

  if (loadState === 'error') {
    return (
      <div className="fixed bottom-10 right-4 z-40 w-[min(380px,calc(100vw-32px))] rounded-[10px] border border-border bg-app-surface p-3 shadow-lg flex items-center justify-between gap-2" role="alert" data-command-asks="error">
        <span className="text-[11px] text-accent-red">Could not check for commands waiting for your approval.</span>
        <Button variant="secondary" onClick={() => void reload()}>Try again</Button>
      </div>
    );
  }
  // Loading, or nothing waiting: nothing to show.
  if (asks.length === 0 || shown.ask === null) return announce;
  const ask: OwnCommandAsk = shown.ask;
  const held = shown.held;

  return (
    <>
    {announce}
    <section
      ref={boxRef}
      onFocus={focus.onFocus}
      onBlur={focus.onBlur}
      className="fixed bottom-10 right-4 z-40 w-[min(420px,calc(100vw-32px))] rounded-[10px] border border-accent bg-app-surface p-4 shadow-lg flex flex-col gap-2"
      aria-labelledby="command-ask-title"
      data-command-ask={ask.jobId}
    >
      <div className="flex items-center justify-between gap-2">
        <h2 id="command-ask-title" className="text-[13px] font-semibold text-text-primary">A command needs your approval</h2>
        {shown.gone ? (
          <span className="text-[10px] text-text-secondary">{asks.length} waiting</span>
        ) : (
          asks.length > 1 && <span className="text-[10px] text-text-secondary">{shown.place} of {asks.length}</span>
        )}
      </div>
      <p className="text-[12px] text-text-secondary">
        {ask.callerName ? <strong className="text-text-primary">{ask.callerName}</strong> : 'An outside caller'} wants to run
      </p>
      <code className={`block max-h-24 overflow-auto rounded-md border border-border bg-app-base px-2 py-1 font-mono text-[11px] break-all ${shown.gone ? 'text-text-secondary line-through' : 'text-text-primary'}`} data-command-ask-line>
        {ask.command}
      </code>
      <p className="text-[11px] text-text-secondary break-all">in {ask.folder}</p>
      <p className="text-[11px] text-text-secondary">
        After a yes, only this exact command, with these same arguments in this folder, runs without asking. Any change
        asks again. Unanswered, it fails at {time(ask.expiresAt)}.
      </p>
      {shown.gone && (
        <p className="text-[11px] text-accent-red" role="status" data-command-ask-gone>
          This command is no longer waiting for your approval: it was cancelled or answered elsewhere. Nothing was approved.
        </p>
      )}
      {error && <p className="text-[11px] text-accent-red" role="alert">{error}</p>}
      <div className="flex flex-wrap items-center justify-end gap-2">
        <Button variant="secondary" disabled={busy} onClick={() => setLater(new Set(all.map((a) => a.jobId)))} title="Hide this until another command asks; its Queue row still asks" data-command-later>Later</Button>
        {shown.gone ? (
          <Button variant="secondary" disabled={busy} onClick={shown.next} data-command-show-next>Show the next</Button>
        ) : (
          asks.length > 1 && <Button variant="secondary" disabled={busy} onClick={shown.next}>Next</Button>
        )}
        <Button variant="secondary" disabled={busy || shown.gone} onClick={() => void deny(ask.jobId)} data-command-deny>Don&apos;t run</Button>
        {/* Held (aria-disabled, still focusable) for a moment after the shown command changes, so a click on its way lands on nothing. */}
        <Button
          variant="primary"
          disabled={busy || shown.gone}
          aria-disabled={held}
          className={held ? 'opacity-50 cursor-not-allowed' : ''}
          title={held && !shown.gone ? 'The command just changed: read it first' : undefined}
          onClick={() => {
            if (!held) void approve(ask.jobId);
          }}
          data-command-approve
        >
          Approve
        </Button>
      </div>
    </section>
    </>
  );
}
