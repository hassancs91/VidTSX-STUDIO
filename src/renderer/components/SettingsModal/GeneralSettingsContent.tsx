import { Button, SectionHeader } from '@shared/components';
import type { RenderCpuUsage, RenderGpuBackend, RenderHardwareAcceleration } from '@shared/ipc/types';
import type { ExportEngineId } from '@shared/studio/export-engines';
import { AppInfoSection } from './AppInfoSection';
import { RenderTimeoutRow } from './rows/RenderTimeoutRow';
import { CpuUsageDefaultRow } from './rows/CpuUsageDefaultRow';
import { RenderQueueLimitsRow } from './rows/RenderQueueLimitsRow';
import { OutsideAccessRow } from './rows/OutsideAccessRow';
import { OwnCommandsRow } from './rows/OwnCommandsRow';
import { BackgroundRow } from './rows/BackgroundRow';
import { GpuBackendDefaultRow } from './rows/GpuBackendDefaultRow';
import { HardwareAccelerationDefaultRow } from './rows/HardwareAccelerationDefaultRow';
import { ExportEngineDefaultRow } from './rows/ExportEngineDefaultRow';
import { ExportOutputDefaultRow } from './rows/ExportOutputDefaultRow';
import type { RenderQualityLevel, ResolutionPresetId } from '@shared/render-presets';
import { CrashReportingRow } from './rows/CrashReportingRow';
import { ProxyGpuEncoderRow } from './rows/ProxyGpuEncoderRow';
import { NewsRow } from './rows/NewsRow';
import { LibraryFolderRow } from './rows/LibraryFolderRow';
import { LibrarySearchRow } from './rows/LibrarySearchRow';
import { DecisionsRow } from './rows/DecisionsRow';
import { UpdateSection } from './UpdateSection';

export function GeneralSettingsContent({
  outputFolder,
  renderTimeoutSeconds,
  renderDefaultCpuUsage,
  renderDefaultGpuBackend,
  renderDefaultHardwareAcceleration,
  renderDefaultExportEngine,
  renderDefaultExportResolution,
  renderDefaultExportQuality,
  crashReportingEnabled,
  crashReportingAvailable,
  settingsLoading,
  browseOutputFolder,
  setRenderTimeoutSeconds,
  setRenderDefaultCpuUsage,
  setRenderDefaultGpuBackend,
  setRenderDefaultHardwareAcceleration,
  setRenderDefaultExportEngine,
  setRenderDefaultExportOutput,
  setCrashReportingEnabled,
}: {
  outputFolder: string;
  renderTimeoutSeconds: number;
  renderDefaultCpuUsage: RenderCpuUsage;
  renderDefaultGpuBackend: RenderGpuBackend;
  renderDefaultHardwareAcceleration: RenderHardwareAcceleration;
  renderDefaultExportEngine: ExportEngineId;
  renderDefaultExportResolution: ResolutionPresetId;
  renderDefaultExportQuality: RenderQualityLevel;
  crashReportingEnabled: boolean;
  crashReportingAvailable: boolean;
  settingsLoading: boolean;
  browseOutputFolder: () => void;
  setRenderTimeoutSeconds: (seconds: number) => Promise<boolean>;
  setRenderDefaultCpuUsage: (value: RenderCpuUsage) => Promise<boolean>;
  setRenderDefaultGpuBackend: (value: RenderGpuBackend) => Promise<boolean>;
  setRenderDefaultHardwareAcceleration: (value: RenderHardwareAcceleration) => Promise<boolean>;
  setRenderDefaultExportEngine: (value: ExportEngineId) => Promise<boolean>;
  setRenderDefaultExportOutput: (value: { resolution: ResolutionPresetId; quality: RenderQualityLevel }) => Promise<boolean>;
  setCrashReportingEnabled: (enabled: boolean) => Promise<boolean>;
}) {
  const truncatePath = (p: string, maxLen = 40) => {
    if (p.length <= maxLen) return p;
    const start = p.slice(0, 15);
    const end = p.slice(-22);
    return `${start}...${end}`;
  };

  return (
    <>
      <SectionHeader>Output</SectionHeader>
      <div className="bg-app-base rounded-[10px] p-3 border border-border">
        <div className="flex items-center justify-between">
          <div>
            <div className="text-[11px] text-text-muted mb-1">
              Default output folder
            </div>
            <div
              className="text-[12px] text-text-secondary font-mono"
              title={outputFolder}
            >
              {settingsLoading ? 'Loading...' : truncatePath(outputFolder)}
            </div>
          </div>
          <Button
            variant="secondary"
            onClick={browseOutputFolder}
            disabled={settingsLoading}
          >
            Browse
          </Button>
        </div>
      </div>

      <SectionHeader>Rendering</SectionHeader>
      <div className="flex flex-col gap-2">
        <CpuUsageDefaultRow
          renderDefaultCpuUsage={renderDefaultCpuUsage}
          setRenderDefaultCpuUsage={setRenderDefaultCpuUsage}
          settingsLoading={settingsLoading}
        />
        <GpuBackendDefaultRow
          renderDefaultGpuBackend={renderDefaultGpuBackend}
          setRenderDefaultGpuBackend={setRenderDefaultGpuBackend}
          settingsLoading={settingsLoading}
        />
        <HardwareAccelerationDefaultRow
          renderDefaultHardwareAcceleration={renderDefaultHardwareAcceleration}
          setRenderDefaultHardwareAcceleration={setRenderDefaultHardwareAcceleration}
          settingsLoading={settingsLoading}
        />
        <ExportEngineDefaultRow
          renderDefaultExportEngine={renderDefaultExportEngine}
          setRenderDefaultExportEngine={setRenderDefaultExportEngine}
          settingsLoading={settingsLoading}
        />
        <ExportOutputDefaultRow
          renderDefaultExportResolution={renderDefaultExportResolution}
          renderDefaultExportQuality={renderDefaultExportQuality}
          setRenderDefaultExportOutput={setRenderDefaultExportOutput}
          settingsLoading={settingsLoading}
        />
        <RenderTimeoutRow
          renderTimeoutSeconds={renderTimeoutSeconds}
          setRenderTimeoutSeconds={setRenderTimeoutSeconds}
          settingsLoading={settingsLoading}
        />
        <ProxyGpuEncoderRow />
      </div>

      <SectionHeader>Render queue</SectionHeader>
      <RenderQueueLimitsRow />

      <SectionHeader>Background</SectionHeader>
      <BackgroundRow />

      <SectionHeader>Outside access</SectionHeader>
      <OutsideAccessRow />
      <OwnCommandsRow />

      {/* Image models folder controls moved to the dedicated "AI Models" screen. */}

      <SectionHeader>Library</SectionHeader>
      <div className="flex flex-col gap-2">
        <LibraryFolderRow />
        <LibrarySearchRow />
        <DecisionsRow />
      </div>

      <SectionHeader>Privacy</SectionHeader>
      <div className="flex flex-col gap-2">
        <CrashReportingRow
          crashReportingEnabled={crashReportingEnabled}
          crashReportingAvailable={crashReportingAvailable}
          setCrashReportingEnabled={setCrashReportingEnabled}
          settingsLoading={settingsLoading}
        />
        <NewsRow />
      </div>

      <SectionHeader>Updates</SectionHeader>
      <UpdateSection />

      <SectionHeader>About</SectionHeader>
      <AppInfoSection />
    </>
  );
}
