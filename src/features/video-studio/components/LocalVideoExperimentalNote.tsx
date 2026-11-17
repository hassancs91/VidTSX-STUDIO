import { StatusBadge } from '@shared/components';
import { localVideoNotice } from '../services/local-video-notice';

/**
 * Videos panel: the "Experimental" badge and one quiet line, shown while the
 * local (open source) provider is selected and the release switch is on.
 */
export function LocalVideoExperimentalNote({ providerId }: { providerId: string | null }) {
  const notice = localVideoNotice(providerId);
  if (!notice) return null;

  return (
    <div data-local-video-experimental="panel" className="flex flex-col items-start gap-1">
      <StatusBadge tone={notice.tone}>{notice.badge}</StatusBadge>
      <div className="text-[10px] leading-snug text-text-dim">{notice.line}</div>
    </div>
  );
}
