import { useCallback } from 'react';
import { ArrowUpCircle } from 'lucide-react';
import { useToast } from '@renderer/contexts/ToastContext';
import type { HomeUpdate } from '@shared/ipc/types';
import { greetingFor } from '../services/home-format';

interface Props {
  version: string;
  update: HomeUpdate | null;
}

/** Prism plan §9.1: the greeting is the screen's header, so it is drawn as the
 *  mockup's display line. One class set — `text-[13px] font-medium` here puts
 *  it back to the size it had under the old toolbar row. */
const GREETING_CLASS = 'font-display text-[26px] font-[650] leading-none tracking-[-0.03em] text-text-primary';

/** The time-of-day word carries the spectrum (the mockup's one use of it on
 *  Home). An empty string draws the whole greeting in plain text. */
const GREETING_WORD_CLASS = 'bg-spectrum bg-clip-text text-transparent';

/** The first row of the content: greeting left, version and the update chip
 *  right. The chip only appears when an update is staged and ready — the
 *  status bar's own chip owns the toast, so this one is quiet. */
export function HomeHeader({ version, update }: Props) {
  const { showToast } = useToast();
  const greeting = greetingFor(new Date().getHours());
  // Same words, two spans: "Good" plain, the rest in the spectrum.
  const split = greeting.indexOf(' ');
  const lead = split < 0 ? '' : greeting.slice(0, split + 1);
  const word = split < 0 ? greeting : greeting.slice(split + 1);

  const install = useCallback(async () => {
    const res = await window.api.updaterInstall();
    if (res && !res.success && res.reason === 'busy') {
      showToast(`Can't restart yet — ${res.blockers?.join(', ') ?? 'work in progress'}.`, 'info');
    }
  }, [showToast]);

  return (
    <div className="flex items-end justify-between gap-4" data-home-header>
      <div className={GREETING_CLASS}>
        {lead}
        <span className={GREETING_WORD_CLASS}>{word}</span>
      </div>
      <div className="flex items-center gap-2.5 text-[11px] text-text-muted">
        {update?.downloadingPercent !== null && update?.downloadingPercent !== undefined && (
          <span className="flex items-center gap-1 text-text-dim" title="An update is downloading">
            <ArrowUpCircle size={12} strokeWidth={1.5} className="animate-pulse" />
            Updating… {update.downloadingPercent}%
          </span>
        )}
        {update?.readyVersion && (
          <button
            onClick={() => void install()}
            data-home-update-chip
            title={`Restart to install version ${update.readyVersion}`}
            className="flex items-center gap-1.5 px-2.5 h-[24px] rounded-[8px] bg-app-surface text-text-primary hover:bg-app-hover transition-colors"
            style={{ border: '0.5px solid var(--color-border-hover)' }}
          >
            <ArrowUpCircle size={12} strokeWidth={1.5} className="text-accent" />
            Update {update.readyVersion} ready
          </button>
        )}
        {version && (
          <span data-home-version className="font-mono">
            VidTSX Studio v{version}
          </span>
        )}
      </div>
    </div>
  );
}
