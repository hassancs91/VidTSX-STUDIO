// The Creator library's "Studio" section (SHOT_QUALITY_DESIGN.md Q2): a live
// view of every Studio project's shot folders, grouped by project. Opening a
// version loads it into the Creator editor like any library version; saving
// appends v(n+1) into the shot's own folder (append-only — useMotionProject
// enforces it), where Studio's version picker finds it on its next scan.
//
// Deliberately read-only beyond open: no rename/delete/drag — the shot folder
// name IS the Studio registry id, and Studio owns that contract. Refreshes on
// mount and window focus (the no-watcher precedent).

import { useEffect, useState } from 'react';
import type { StudioShotLibraryProjectIpc } from '../../../shared/ipc/types';
import { ChevronIcon, TsxIcon, ProjectIcon } from '@shared/components/library-icons';

// Same flat rows as the library above it (MotionLibraryPanel).
const ROW = 'flex items-center gap-1 px-2 transition-colors rounded-[8px] hover:bg-app-hover';

interface StudioShotsSectionProps {
  onLoadVersion: (filePath: string, folderPath: string) => void;
  /** The folder open in the editor — highlights the matching shot row. */
  activeFolderPath?: string | undefined;
  /** Bumped by the owner after a save lands in a Studio shot folder, so the
   *  list rescans without waiting for a window-focus event. */
  refreshKey?: number;
}

export function StudioShotsSection({ onLoadVersion, activeFolderPath, refreshKey = 0 }: StudioShotsSectionProps) {
  const [projects, setProjects] = useState<StudioShotLibraryProjectIpc[]>([]);
  const [expandedProjects, setExpandedProjects] = useState<Set<string>>(new Set());
  const [expandedShots, setExpandedShots] = useState<Set<string>>(new Set());

  const refresh = () => {
    void window.api.studioShotLibrary().then((res) => {
      if (res.success && res.projects) setProjects(res.projects);
    });
  };

  useEffect(() => {
    refresh();
    window.addEventListener('focus', refresh);
    return () => window.removeEventListener('focus', refresh);
    // refreshKey re-triggers the scan after an in-app save.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [refreshKey]);

  /** Open a shot at its CURRENT newest version: the mounted list can be stale
   *  (it refreshes on focus/save, not on every screen switch), so re-scan
   *  before resolving "newest" — folder-as-truth. */
  const openShotFresh = (shotFolderPath: string) => {
    void window.api.studioShotLibrary().then((res) => {
      if (!res.success || !res.projects) return;
      setProjects(res.projects);
      const shot = res.projects
        .flatMap((p) => p.shots)
        .find((s) => s.folderPath === shotFolderPath);
      const newest = shot?.versions[shot.versions.length - 1];
      if (newest) onLoadVersion(newest, shotFolderPath);
    });
  };

  if (projects.length === 0) return null;

  const toggle = (set: React.Dispatch<React.SetStateAction<Set<string>>>, key: string) =>
    set((prev) => {
      const next = new Set(prev);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });

  return (
    <>
      <div className="flex items-center gap-2 px-1 pt-2 pb-0.5">
        <span className="font-mono text-[10px] text-text-dim uppercase tracking-[0.14em]">Studio</span>
      </div>

      {projects.map((project) => {
        const isExpanded = expandedProjects.has(project.projectId);
        return (
          <div
            key={project.projectId}
            className="rounded-[8px]"
          >
            <div className={`${ROW} py-1.5 text-text-secondary`}>
              <button
                onClick={() => {
                  if (!isExpanded) refresh();
                  toggle(setExpandedProjects, project.projectId);
                }}
                className="shrink-0 cursor-pointer"
              >
                <ChevronIcon open={isExpanded} />
              </button>
              <span className="shrink-0 text-text-dim">
                <ProjectIcon />
              </span>
              <span
                className="text-[12px] font-medium truncate flex-1 cursor-pointer"
                onClick={() => {
                  if (!isExpanded) refresh();
                  toggle(setExpandedProjects, project.projectId);
                }}
              >
                {project.projectName}
              </span>
              <span className="font-mono text-[10px] text-text-dim shrink-0">{project.shots.length}</span>
            </div>

            {isExpanded && (
              <div className="flex flex-col gap-0.5 pl-3 pr-1 pb-1">
                {project.shots.map((shot) => {
                  const newest = shot.versions[shot.versions.length - 1];
                  const shotKey = shot.folderPath;
                  const shotExpanded = expandedShots.has(shotKey);
                  const isActive = activeFolderPath === shot.folderPath;
                  return (
                    <div key={shotKey}>
                      <div
                        className={`${ROW} py-1 cursor-pointer ${
                          isActive ? 'bg-app-hover text-text-primary font-semibold shadow-fringe' : 'text-text-muted'
                        }`}
                        onClick={() => {
                          openShotFresh(shot.folderPath);
                          toggle(setExpandedShots, shotKey);
                        }}
                      >
                        <button
                          onClick={(e) => {
                            e.stopPropagation();
                            toggle(setExpandedShots, shotKey);
                          }}
                          className="shrink-0 cursor-pointer"
                        >
                          <ChevronIcon open={shotExpanded} />
                        </button>
                        <span className="shrink-0 text-text-dim">
                          <TsxIcon />
                        </span>
                        <span className="text-[12px] truncate flex-1">{shot.name}</span>
                        <span className="font-mono text-[9px] font-normal text-text-dim shrink-0">
                          {newest ? (/v(\d+)\.tsx$/.exec(newest)?.[0]?.replace('.tsx', '') ?? '') : ''}
                        </span>
                      </div>
                      {shotExpanded &&
                        shot.versions.map((versionPath) => {
                          const fileName = versionPath.split(/[/\\]/).pop() ?? versionPath;
                          return (
                            <div
                              key={versionPath}
                              className="flex items-center gap-1 pl-7 pr-2 py-1 rounded-[8px] text-[11px] text-text-muted transition-colors cursor-pointer hover:bg-app-hover"
                              onClick={() => onLoadVersion(versionPath, shot.folderPath)}
                            >
                              <span className="shrink-0 text-text-dim">
                                <TsxIcon />
                              </span>
                              {fileName}
                            </div>
                          );
                        })}
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        );
      })}
    </>
  );
}
