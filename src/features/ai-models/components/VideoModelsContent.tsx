import { useMemo } from 'react';
import { StatusBadge } from '@shared/components';
import { useLicenceGate } from '../hooks/useLicenceGate';
import { useVideoLibrary } from '../hooks/useVideoLibrary';
import { profileToCatalogRow, splitCatalogSections } from '../services/catalog-sections';
import { profileLicences } from '../services/licence-gate';
import { licencesByModelId } from '../services/licence-line';
import { localVideoExperimentalLabel } from '../services/local-video-label';
import { recommendedCaption } from '../services/recommended-caption';
import { InstalledModelsList } from './InstalledModelsList';
import { LicencePrompt } from './LicencePrompt';
import { AllModelsList } from './local/AllModelsList';
import { LocalModelPage } from './local/LocalModelPage';
import { LocalModelStatusStrip } from './local/LocalModelStatusStrip';
import { RecommendedModelsList } from './local/RecommendedModelsList';
import { SdCliRuntimeChip } from './local/SdCliRuntimeChip';

/**
 * The Video section on the local-model template (docs/ai-models-redesign.md
 * §3.3 / §3.5): sd-cli chip + models folder, Installed, the recommended
 * picks with a "Tested" chip where a release pass generated a clip, and the
 * full catalog behind "All models". This page manages models only — a ready
 * model generates from the Videos screen, Studio, the agents and Flows through
 * the video engine's "Local (open source)" provider (D3).
 */
export function VideoModelsContent() {
  const lib = useVideoLibrary();
  const gate = useLicenceGate();

  const sections = useMemo(() => {
    const split = splitCatalogSections(lib.scan.profiles);
    return { recommended: split.recommended.map(profileToCatalogRow), all: split.all.map(profileToCatalogRow) };
  }, [lib.scan.profiles]);

  // Licence first (plan L2): the confirm or the dialog runs before either download starts.
  const licencesOf = (id: string) => profileLicences(lib.scan.profiles, id);
  const installedLicences = useMemo(() => licencesByModelId(lib.scan.profiles), [lib.scan.profiles]);

  const readyCount = lib.scan.installed.filter((m) => m.ready).length;
  const experimental = localVideoExperimentalLabel();
  const catalogActions = {
    onDownload: gate.guard(licencesOf, lib.downloadProfile),
    onPause: lib.pauseDownload,
    onResume: lib.resumeDownload,
    onCancel: lib.cancelDownload,
    onOpenExternal: lib.openExternal,
    // X94: a link-only entry asks for its licence before "Get ↗" opens the source page.
    onOpenSource: gate.guard(licencesOf, (_id: string, url: string) => lib.openExternal(url), 'open-page'),
  };

  return (
    <LocalModelPage
      strip={
        <LocalModelStatusStrip
          runtime={<SdCliRuntimeChip />}
          folder={lib.scan.folder}
          onOpenFolder={lib.openFolder}
          onRescan={lib.rescan}
          note={
            <span className="flex flex-wrap items-center gap-1.5">
              {experimental && (
                <span data-local-video-experimental="models" className="inline-flex">
                  <StatusBadge tone={experimental.tone} title={experimental.title}>{experimental.label}</StatusBadge>
                </span>
              )}
              {readyCount > 0 ? (
                <StatusBadge tone="success">{`${readyCount} ready`}</StatusBadge>
              ) : (
                <StatusBadge tone="neutral">No model ready</StatusBadge>
              )}
              Ready models generate as “Local (open source)” in Videos, Studio, the agents and Flows.
            </span>
          }
        />
      }
      loading={lib.loading}
      error={lib.error ? { message: lib.error } : null}
      onClearError={lib.clearError}
      installed={
        <InstalledModelsList
          installed={lib.scan.installed}
          unrecognized={lib.scan.unrecognized}
          activeModelId={null}
          onDelete={lib.removeModel}
          onReveal={lib.openFolder}
          onOpenExternal={lib.openExternal}
          downloads={lib.downloads}
          rowErrors={lib.rowErrors}
          licences={installedLicences}
          onDownloadCompanions={gate.guard(licencesOf, lib.downloadCompanions)}
          onPauseDownload={lib.pauseDownload}
          onResumeDownload={lib.resumeDownload}
          onCancelDownload={lib.cancelDownload}
        />
      }
      recommended={
        <RecommendedModelsList
          rows={sections.recommended}
          downloads={lib.downloads}
          caption={recommendedCaption(sections.recommended.length)}
          {...catalogActions}
        />
      }
      all={<AllModelsList rows={sections.all} downloads={lib.downloads} {...catalogActions} />}
    >
      <LicencePrompt step={gate.step} onAccept={gate.accept} onCancel={gate.cancel} onOpenExternal={lib.openExternal} />
    </LocalModelPage>
  );
}
