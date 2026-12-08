import { useEffect, useRef, useState } from 'react';
import { Button } from '@shared/components/Button';
import type { OwnCommandAsk } from '@shared/ipc/types';
import { useCommandAsks } from '../hooks/useCommandAsks';
import { useCommandApprovalActions } from '../hooks/useCommandApprovalActions';

const time = (ms: number) => new Date(ms).toLocaleString([], { weekday: 'short', hour: '2-digit', minute: '2-digit' });

/** The app-wide ask (T37, D9): a command new for its folder waits until the
 *  user says yes or no here (or on its Queue row). Shown on every screen;
 *  a tray notification's click brings the window back with it focused. */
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
  const [index, setIndex] = useState(0);
  const boxRef = useRef<HTMLElement>(null);

  // A notification's click opens its own ask, focused once.
  const focusedFor = useRef<string | null>(null);
  useEffect(() => {
    if (!openedJobId || focusedFor.current === openedJobId) return;
    const at = asks.findIndex((a) => a.jobId === openedJobId);
    if (at < 0) return;
    focusedFor.current = openedJobId;
    setIndex(at);
    requestAnimationFrame(() => boxRef.current?.querySelector<HTMLButtonElement>('[data-command-approve]')?.focus());
  }, [openedJobId, asks]);

  if (loadState === 'error') {
    return (
      <div className="fixed bottom-10 right-4 z-40 w-[min(380px,calc(100vw-32px))] rounded-[10px] border border-border bg-app-surface p-3 shadow-lg flex items-center justify-between gap-2" role="alert" data-command-asks="error">
        <span className="text-[11px] text-accent-red">Could not check for commands waiting for your approval.</span>
        <Button variant="secondary" onClick={() => void reload()}>Try again</Button>
      </div>
    );
  }
  // Loading, or nothing waiting: nothing to show.
  if (asks.length === 0) return null;
  const ask: OwnCommandAsk = asks[Math.min(index, asks.length - 1)];

  return (
    <section
      ref={boxRef}
      className="fixed bottom-10 right-4 z-40 w-[min(420px,calc(100vw-32px))] rounded-[10px] border border-accent bg-app-surface p-4 shadow-lg flex flex-col gap-2"
      aria-labelledby="command-ask-title"
      data-command-ask={ask.jobId}
    >
      <div className="flex items-center justify-between gap-2">
        <h2 id="command-ask-title" className="text-[13px] font-semibold text-text-primary">A command needs your approval</h2>
        {asks.length > 1 && <span className="text-[10px] text-text-dim">{Math.min(index, asks.length - 1) + 1} of {asks.length}</span>}
      </div>
      <p className="text-[12px] text-text-secondary">
        {ask.callerName ? <strong className="text-text-primary">{ask.callerName}</strong> : 'An outside caller'} wants to run
      </p>
      <code className="block max-h-24 overflow-auto rounded-md border border-border bg-app-base px-2 py-1 font-mono text-[11px] text-text-primary break-all" data-command-ask-line>
        {ask.command}
      </code>
      <p className="text-[11px] text-text-secondary break-all">in {ask.folder}</p>
      <p className="text-[11px] text-text-dim">
        After a yes, the same program and script in this folder run without asking, even with other arguments. Code written
        inline (such as node -e) runs without asking only when it is exactly the same. Unanswered, it fails at {time(ask.expiresAt)}.
      </p>
      {error && <p className="text-[11px] text-accent-red" role="alert">{error}</p>}
      <div className="flex flex-wrap items-center justify-end gap-2">
        <Button variant="secondary" disabled={busy} onClick={() => setLater(new Set(all.map((a) => a.jobId)))} title="Hide this until another command asks; its Queue row still asks" data-command-later>Later</Button>
        {asks.length > 1 && (
          <Button variant="secondary" disabled={busy} onClick={() => setIndex((i) => (i + 1) % asks.length)}>Next</Button>
        )}
        <Button variant="secondary" disabled={busy} onClick={() => void deny(ask.jobId)} data-command-deny>Don&apos;t run</Button>
        <Button variant="primary" disabled={busy} onClick={() => void approve(ask.jobId)} data-command-approve>Approve</Button>
      </div>
    </section>
  );
}
