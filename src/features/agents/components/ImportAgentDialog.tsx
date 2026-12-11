// Importing a `.vidtsxagent` (agents plan §1.6, §1.7).
//
// The package is READ before it is installed — `AGENTS_INSPECT` with a file
// path — so the user sees the same manifest, capability list and trust tag the
// details dialog shows, and decides on that. A tampered package never reaches
// this screen: it is refused while being read.
//
// Install is one click either way. What stops it is a package that will not
// open (an error), a DIFFERENT PUBLISHER than the copy in use, or a DOWNGRADE —
// the last two ask first (§1.6), publisher before downgrade, and the next click
// answers yes to every question on screen.

import { useEffect, useState, type ReactNode } from 'react';
import { AlertTriangle, X } from 'lucide-react';
import type { InstalledAgent } from '@shared/types/agents';
import type { InstallConfirmations, InstallOutcome } from '../hooks/useInstalledAgents';
import { capabilitiesFor, publisherLabel, trustTagFor } from '../services/manifest-summary';
import { TrustBadge } from './TrustBadge';

interface Props {
  filePath: string;
  /** Resolves to the installed agent, or reports what stopped it. */
  onInstall: (filePath: string, confirmed: InstallConfirmations) => Promise<InstallOutcome>;
  onClose: () => void;
  onInstalled: (agent: InstalledAgent) => void;
}

function Caution({ children }: { children: ReactNode }) {
  return (
    <div className="rounded-[8px] px-2 py-1.5 text-[10px] leading-snug text-accent-amber bg-accent-amber/10">
      {children}
    </div>
  );
}

export function ImportAgentDialog({ filePath, onInstall, onClose, onInstalled }: Props) {
  const [agent, setAgent] = useState<InstalledAgent | null>(null);
  const [licensee, setLicensee] = useState<{ name: string; orderId?: string } | null>(null);
  const [readError, setReadError] = useState<string | null>(null);
  const [installing, setInstalling] = useState(false);
  /** The questions on screen — the next Install click says yes to them. */
  const [asked, setAsked] = useState<InstallConfirmations>({});
  const [replacing, setReplacing] = useState<InstalledAgent | null>(null);
  const [downgradeFrom, setDowngradeFrom] = useState<string | null>(null);

  useEffect(() => {
    let disposed = false;
    void window.api.agentsInspect({ filePath }).then((result) => {
      if (disposed) return;
      if (result.success && result.agent) {
        setAgent(result.agent);
        setLicensee(result.licensee ?? null);
      } else {
        setReadError(result.error ?? 'That file is not an agent package this app can read.');
      }
    });
    return () => {
      disposed = true;
    };
  }, [filePath]);

  const install = async (): Promise<void> => {
    setInstalling(true);
    const result = await onInstall(filePath, asked);
    setInstalling(false);
    if (result.needsConfirm === 'publisher') {
      setAsked((prev) => ({ ...prev, publisher: true }));
      setReplacing(result.installed ?? null);
      return;
    }
    if (result.needsConfirm === 'downgrade') {
      setAsked((prev) => ({ ...prev, downgrade: true }));
      setDowngradeFrom(result.installedVersion ?? 'a newer version');
      return;
    }
    if (result.error) {
      setReadError(result.error);
      return;
    }
    if (result.agent) onInstalled(result.agent);
  };

  const tag = agent ? trustTagFor(agent) : null;

  return (
    <div className="fixed inset-0 z-[100] flex items-center justify-center bg-scrim backdrop-blur-[3px] p-6" onClick={onClose}>
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-[440px] rounded-[14px] bg-app-surface border border-border-hover shadow-dialog"
      >
        <div
          className="flex items-center justify-between px-4 h-[40px]"
          style={{ borderBottom: '0.5px solid var(--color-border)' }}
        >
          <span className="font-display text-[13px] font-semibold tracking-[-0.01em] text-text-primary">Import an agent</span>
          <button onClick={onClose} title="Close" className="text-text-muted hover:text-text-primary transition-colors p-1 -m-1 rounded hover:bg-app-hover">
            <X size={14} strokeWidth={1.75} />
          </button>
        </div>

        <div className="p-4 space-y-3">
          {readError ? (
            <div className="flex items-start gap-2 text-[11px] text-accent-red leading-snug whitespace-pre-wrap">
              <AlertTriangle size={12} strokeWidth={1.75} className="shrink-0 mt-[2px]" />
              <span>{readError}</span>
            </div>
          ) : !agent || !tag ? (
            <div className="text-[11px] text-text-dim">Reading the package…</div>
          ) : (
            <>
              <div className="flex items-baseline gap-2">
                <span className="text-[13px] font-semibold text-text-primary">{agent.manifest.name}</span>
                <span className="font-mono text-[10px] text-text-dim">{agent.manifest.version}</span>
              </div>
              <div className="text-[11px] text-text-secondary leading-snug">
                {agent.manifest.description}
              </div>
              <div className="flex items-center gap-2">
                <TrustBadge tag={tag} builtIn={agent.origin === 'builtin'} />
                <span className="text-[10px] text-text-dim">by {agent.manifest.author.name}</span>
              </div>
              {tag.notice ? <Caution>{tag.notice}</Caution> : null}
              {licensee ? (
                <div className="text-[10px] text-text-dim">Licensed to {licensee.name}</div>
              ) : null}

              <div>
                <div className="text-[11px] font-medium text-text-muted mb-1">What it can do</div>
                {capabilitiesFor(agent.manifest).map((c) => (
                  <div key={c.id} className="text-[11px] text-text-secondary leading-snug">
                    {c.label}
                  </div>
                ))}
              </div>

              {asked.publisher ? (
                <Caution>
                  {replacing
                    ? `The copy you have (${replacing.manifest.version}) is ${publisherLabel(replacing)}. `
                    : ''}
                  This package is {publisherLabel(agent)}, and it is not from the same publisher.
                  Install it only if you trust where you got it.
                </Caution>
              ) : null}
              {downgradeFrom ? (
                <Caution>
                  Version {downgradeFrom} is already installed. Installing {agent.manifest.version}{' '}
                  replaces it with an older one.
                </Caution>
              ) : null}
            </>
          )}
        </div>

        <div
          className="flex items-center justify-end gap-2 px-4 py-3"
          style={{ borderTop: '0.5px solid var(--color-border)' }}
        >
          <button
            onClick={onClose}
            className="rounded-[8px] px-2.5 py-1 text-[11px] text-text-secondary hover:bg-app-hover hover:text-text-primary"
            style={{ border: '0.5px solid var(--color-border-hover)' }}
          >
            Cancel
          </button>
          <button
            onClick={() => void install()}
            disabled={!agent || installing || Boolean(readError)}
            className="rounded-[8px] bg-spectrum px-2.5 py-1 text-[11px] font-bold text-on-accent hover:brightness-110 disabled:opacity-40 disabled:hover:brightness-100"
          >
            {installing
              ? 'Installing…'
              : asked.downgrade
                ? 'Install the older version'
                : asked.publisher
                  ? 'Install anyway'
                  : 'Install'}
          </button>
        </div>
      </div>
    </div>
  );
}
