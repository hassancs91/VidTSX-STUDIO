import { isFeatureEnabled } from '@shared/feature-flags';
import type { HomeStatus } from '@shared/ipc/types';
import { goToScreen } from '../services/home-navigation';
import { SectionRow } from './SectionRow';

type Tone = 'ok' | 'warn' | 'off' | 'busy';

const TONE_COLOR: Record<Tone, string> = {
  ok: 'var(--color-accent-green)',
  warn: 'var(--color-accent-amber)',
  busy: 'var(--color-accent)',
  off: 'var(--color-text-dim)',
};

interface Cell {
  id: string;
  label: string;
  value: string;
  tone: Tone;
  screen: string;
  /** Section of the target screen (the AI Models rail), when it has one. */
  section?: string;
  title: string;
}

/** The four facts as cells — pure, so the strip is one map. */
export function statusCells(status: HomeStatus): Cell[] {
  const providers = status.providersConfigured;
  const runtime = status.aiRuntime;
  const running = status.queueRunning;
  const failed = status.queueFailed;
  const queued = status.queueQueued;
  return [
    {
      id: 'providers',
      label: 'Providers',
      value: `${providers} of ${status.providersTotal} configured`,
      tone: providers > 0 ? 'ok' : 'off',
      screen: 'ai-models',
      section: 'providers',
      title: 'Provider keys — open the AI page',
    },
    {
      id: 'runtime',
      label: 'AI runtime',
      value: runtime === 'installed' ? 'Installed' : runtime === 'broken' ? 'Needs repair' : 'Not installed',
      tone: runtime === 'installed' ? 'ok' : runtime === 'broken' ? 'warn' : 'off',
      screen: 'ai-models',
      section: 'overview',
      title: 'The optional local runtime (background removal, 3D)',
    },
    {
      id: 'queue',
      label: 'Render queue',
      value:
        running === 0 && failed === 0 && queued === 0
          ? 'Idle'
          : [
              running > 0 ? `${running} running` : '',
              queued > 0 ? `${queued} queued` : '',
              failed > 0 ? `${failed} failed` : '',
            ]
              .filter(Boolean)
              .join(' · '),
      tone: failed > 0 ? 'warn' : running > 0 ? 'busy' : 'off',
      screen: 'render',
      title: 'Open the render queue',
    },
    {
      id: 'whisper',
      label: 'Whisper',
      value: !status.whisperInstalled
        ? 'Not installed'
        : status.whisperModels === 0
          ? 'No model downloaded'
          : `${status.whisperModels} model${status.whisperModels === 1 ? '' : 's'}`,
      tone: status.whisperInstalled && status.whisperModels > 0 ? 'ok' : 'off',
      screen: 'ai-models',
      section: 'audio',
      title: 'Local speech-to-text — models download on the AI page',
    },
  ];
}

interface Props {
  status: HomeStatus | null;
}

export function StatusStrip({ status }: Props) {
  const cells = status ? statusCells(status) : [];
  return (
    <section data-home-section="status" className="@container min-w-0">
      <SectionRow title="Status" />
      <div
        className="rounded-[12px] bg-app-surface overflow-hidden"
        style={{ border: '0.5px solid var(--color-border)' }}
      >
        {/* Two by two beside Announcements, four across when the strip has
            the whole row. Every cell draws a right and a bottom line; the
            1 px pull tucks the outer ones under the rounded edge. */}
        <div className="grid grid-cols-1 @min-[440px]:grid-cols-2 @min-[1080px]:grid-cols-4 -mr-px -mb-px">
          {cells.map((cell) => (
            <button
              key={cell.id}
              onClick={() => goToScreen(isFeatureEnabled(cell.screen) ? cell.screen : 'ai-models', cell.section)}
              title={cell.title}
              data-home-status={cell.id}
              className="min-w-0 flex items-center gap-2 px-3 h-[37px] text-left hover:bg-app-raise transition-colors focus-visible:-outline-offset-2"
              style={{
                borderRight: '0.5px solid var(--color-border)',
                borderBottom: '0.5px solid var(--color-border)',
              }}
            >
              <span
                className="shrink-0 rounded-full"
                style={{ width: 6, height: 6, background: TONE_COLOR[cell.tone] }}
              />
              <span className="shrink-0 text-[10px] text-text-muted">{cell.label}</span>
              <span className="font-mono text-[11px] text-text-primary truncate">{cell.value}</span>
            </button>
          ))}
          {!status && (
            <div className="col-span-full px-3 h-[37px] flex items-center text-[11px] text-text-dim">Reading…</div>
          )}
        </div>
      </div>
    </section>
  );
}
