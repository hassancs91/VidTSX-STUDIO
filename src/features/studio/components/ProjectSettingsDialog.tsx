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
          <div className="flex items-center justify-between gap-3 pt-1">
            <div>
              <div className="text-[11px] font-medium text-text-primary">Done</div>
              <div className="text-[10px] text-text-muted">Hide finished projects from the Studio list when Hide done is on.</div>
            </div>
            <button
              type="button"
              role="switch"
              aria-checked={Boolean(project.doneAt)}
              aria-label="Done"
              data-project-done-toggle
              onClick={() =>
                onUpdate((prev) => {
                  if (prev.doneAt) {
                    const { doneAt: _old, ...rest } = prev;
                    return rest;
                  }
                  return { ...prev, doneAt: new Date().toISOString() };
                })
              }
              className={`shrink-0 inline-flex items-center w-[32px] h-[18px] rounded-full p-[2px] transition-colors ${
                project.doneAt ? 'bg-accent' : 'bg-border-hover'
              }`}
            >
              <span
                aria-hidden
                className={`w-[14px] h-[14px] rounded-full transition-transform ${
                  project.doneAt ? 'translate-x-[14px] bg-on-accent' : 'translate-x-0 bg-text-muted'
                }`}
              />
            </button>
          </div>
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
