// The installed-agent list, and the four things the card menu does to it
// (agents plan §1.6, §1.7).

import { useCallback, useEffect, useState } from 'react';
import type { InstalledAgent } from '@shared/types/agents';

export interface InstallOutcome {
  agent?: InstalledAgent;
  /** Install stopped: the package comes from a different publisher than the
   *  copy in use, or is OLDER than what is installed (§1.6). */
  needsConfirm?: 'downgrade' | 'publisher';
  installedVersion?: string;
  /** The copy that would be replaced, for `publisher`. */
  installed?: InstalledAgent;
  error?: string;
}

/** The questions the user has already said yes to. */
export interface InstallConfirmations {
  downgrade?: boolean;
  publisher?: boolean;
}

export function useInstalledAgents() {
  const [agents, setAgents] = useState<InstalledAgent[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | undefined>(undefined);

  const refresh = useCallback(async () => {
    setLoading(true);
    const result = await window.api.agentsList();
    setAgents(result.success && result.agents ? result.agents : []);
    setError(result.success ? undefined : (result.error ?? 'Failed to list agents'));
    setLoading(false);
  }, []);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  // RFA-2: each card says whether its providers are set up. Screens stay
  // mounted, so a provider added in AI → Providers would not show until a
  // re-list: read the list again, quietly, whenever Agents becomes active.
  useEffect(() => {
    const onActive = (event: Event) => {
      if ((event as CustomEvent<{ screen?: string }>).detail?.screen !== 'agents') return;
      const relist = async () => {
        const result = await window.api.agentsList();
        if (result.success && result.agents) setAgents(result.agents);
      };
      void relist();
    };
    window.addEventListener('vidtsx:screen-active', onActive);
    return () => window.removeEventListener('vidtsx:screen-active', onActive);
  }, []);

  const install = useCallback(
    async (filePath: string, confirmed: InstallConfirmations = {}): Promise<InstallOutcome> => {
      const result = await window.api.agentsInstall({
        filePath,
        ...(confirmed.downgrade ? { confirmDowngrade: true } : {}),
        ...(confirmed.publisher ? { confirmPublisherChange: true } : {}),
      });
      if (result.needsConfirm) {
        return {
          needsConfirm: result.needsConfirm,
          ...(result.installedVersion ? { installedVersion: result.installedVersion } : {}),
          ...(result.installed ? { installed: result.installed } : {}),
        };
      }
      if (!result.success) return { error: result.error ?? 'The agent could not be installed.' };
      await refresh();
      return { ...(result.agent ? { agent: result.agent } : {}) };
    },
    [refresh],
  );

  /** Removing a USER copy can bring a shadowed built-in back (§1.6). */
  const remove = useCallback(
    async (agentId: string): Promise<string | undefined> => {
      const result = await window.api.agentsRemove({ agentId });
      await refresh();
      return result.success ? undefined : (result.error ?? 'The agent could not be removed.');
    },
    [refresh],
  );

  /** One fetch, on this click. The app never checks on its own (§1.6). */
  const checkUpdate = useCallback(async (agentId: string): Promise<InstalledAgent | string> => {
    const result = await window.api.agentsCheckUpdate({ agentId });
    if (!result.success || !result.agent) {
      return result.error ?? 'Could not reach the update server.';
    }
    setAgents((prev) =>
      prev.map((a) => (a.manifest.id === agentId ? (result.agent as InstalledAgent) : a)),
    );
    return result.agent;
  }, []);

  return { agents, loading, error, refresh, install, remove, checkUpdate };
}
