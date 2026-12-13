import { Modal } from '@shared/components/Modal';
import type { StudioProject } from '../types';
import type { BrandOption } from '../hooks/useBrandList';
import type { PresetOption } from '../hooks/usePresetList';
import type { ProjectBrandState } from '../hooks/useProjectBrand';
import type { ResolvedCutStyleState } from '../hooks/useResolvedCutStyle';
import { ProjectFormatFields } from './ProjectFormatFields';
import { ProjectTagFields } from './ProjectTagFields';
import { ProjectBrandFields } from './ProjectBrandFields';
import { ProjectCutStyleFields } from './ProjectCutStyleFields';
import { LOOK } from './prism-look';

interface Props {
  isOpen: boolean;
  onClose: () => void;
  project: StudioProject;
  onUpdate: (updater: (prev: StudioProject) => StudioProject) => void;
  /** Frame size goes through the edit history (A1) — one Ctrl+Z step. */
  onSetFrameSize: (width: number, height: number) => void;
  brands: BrandOption[];
  onSetBrand: (brandId: string | null) => void;
  presets: PresetOption[];
  onSetPreset: (presetId: string | null) => void;
  projectBrand: ProjectBrandState;
  /** The resolved cut style (B2) — read-only here. */
  cutStyle: ResolvedCutStyleState;
}

function SectionTitle({ children }: { children: string }) {
  return <div className={`text-[10px] ${LOOK.sectionLabel}`}>{children}</div>;
}

/**
 * Project settings (video-10 feedback item 7.4), opened from the top bar next
 * to Export: the project-level settings in one place: name, frame size, fps, tags,
 * STT model, the Brand + Preset that used to hide in the media pool, and the
 * cut style those resolve to (B2, read-only).
 * Every change lands in the document at once (autosaved); the frame size is
 * also one undo step (A1), the rest are not undoable.
 */
export function ProjectSettingsDialog({
  isOpen,
  onClose,
  project,
  onUpdate,
  onSetFrameSize,
  brands,
  onSetBrand,
  presets,
  onSetPreset,
  projectBrand,
  cutStyle,
}: Props) {
  return (
    <Modal isOpen={isOpen} onClose={onClose} title="Project settings">
      <div className="w-[460px] max-h-[70vh] overflow-y-auto flex flex-col gap-4" data-project-settings>
        <section className="flex flex-col gap-2">
          <SectionTitle>Project</SectionTitle>
          <ProjectFormatFields project={project} onUpdate={onUpdate} onSetFrameSize={onSetFrameSize} />
          <ProjectTagFields tags={project.tags ?? []} onUpdate={onUpdate} />
        </section>
        <section className="flex flex-col gap-2">
          <SectionTitle>Brand and preset</SectionTitle>
          <ProjectBrandFields
            brands={brands}
            brandId={project.settings.brandId}
            onSetBrand={onSetBrand}
            presets={presets}
            presetId={project.settings.presetId}
            onSetPreset={onSetPreset}
            projectBrand={projectBrand}
            onLeave={onClose}
          />
        </section>
        <section className="flex flex-col gap-2">
          <SectionTitle>Cut style</SectionTitle>
          <ProjectCutStyleFields cutStyle={cutStyle} />
        </section>
      </div>
    </Modal>
  );
}
