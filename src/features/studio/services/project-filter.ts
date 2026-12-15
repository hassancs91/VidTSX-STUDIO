// Finding a project on the Studio project screen: the filter rules, the sort
// orders and what the filter lists offer. Pure.

import type { StudioProjectSummary } from '@shared/ipc/types';
import { tagKey } from '@shared/studio/project-tags';

export type ProjectFormat = 'landscape' | 'portrait' | 'square';
export type ProjectSort = 'updated' | 'name' | 'created';

export interface ProjectQuery {
  /** Every typed word must be in the name or in a tag. */
  text: string;
  /** A project must have all of them. */
  tags: string[];
  /** An id, null for "none", absent for any. */
  brandId?: string | null;
  presetId?: string | null;
  format?: ProjectFormat;
  /** Hide projects marked as done (`doneAt` set). */
  hideDone?: boolean;
}

export const EMPTY_QUERY: ProjectQuery = { text: '', tags: [] };

export function isFiltering(query: ProjectQuery): boolean {
  return (
    query.text.trim() !== '' ||
    query.tags.length > 0 ||
    query.brandId !== undefined ||
    query.presetId !== undefined ||
    query.format !== undefined ||
    query.hideDone === true
  );
}

export function projectFormat({ width, height }: { width: number; height: number }): ProjectFormat {
  return width > height ? 'landscape' : width < height ? 'portrait' : 'square';
}

export function filterProjects(projects: readonly StudioProjectSummary[], query: ProjectQuery): StudioProjectSummary[] {
  const words = query.text.toLowerCase().split(/\s+/).filter(Boolean);
  const wanted = query.tags.map(tagKey);
  return projects.filter((project) => {
    const tags = project.tags.map(tagKey);
    const texts = [project.name.toLowerCase(), ...tags];
    return (
      words.every((word) => texts.some((text) => text.includes(word))) &&
      wanted.every((tag) => tags.includes(tag)) &&
      (query.brandId === undefined || (project.brandId ?? null) === query.brandId) &&
      (query.presetId === undefined || (project.presetId ?? null) === query.presetId) &&
      (query.format === undefined || projectFormat(project) === query.format) &&
      (!query.hideDone || !project.doneAt)
    );
  });
}

/** Newest first for the dates, A to Z for the name ("Ep 2" before "Ep 10"). */
export function sortProjects(projects: readonly StudioProjectSummary[], sort: ProjectSort): StudioProjectSummary[] {
  const byUpdated = (a: StudioProjectSummary, b: StudioProjectSummary) => b.updatedAt.localeCompare(a.updatedAt);
  return [...projects].sort((a, b) => {
    if (sort === 'name') return a.name.localeCompare(b.name, undefined, { numeric: true, sensitivity: 'base' }) || byUpdated(a, b);
    if (sort === 'created') return b.createdAt.localeCompare(a.createdAt);
    return byUpdated(a, b);
  });
}

export interface TagCount {
  tag: string;
  count: number;
}

/** Every tag in use, A to Z, with how many projects have it. A picked tag no
 *  project has any more stays listed, so it can be unpicked. */
export function collectTags(projects: readonly StudioProjectSummary[], picked: readonly string[] = []): TagCount[] {
  const byKey = new Map<string, TagCount>();
  for (const project of projects) {
    for (const tag of project.tags) {
      const entry = byKey.get(tagKey(tag));
      if (entry) entry.count += 1;
      else byKey.set(tagKey(tag), { tag, count: 1 });
    }
  }
  for (const tag of picked) if (!byKey.has(tagKey(tag))) byKey.set(tagKey(tag), { tag, count: 0 });
  return [...byKey.values()].sort((a, b) => a.tag.localeCompare(b.tag, undefined, { numeric: true, sensitivity: 'base' }));
}

/** What a brand or preset list offers: the library's, then the ones projects
 *  still name but the library no longer has, under their id. */
export function libraryOptions(
  library: readonly { id: string; name: string }[],
  usedIds: readonly (string | null | undefined)[],
): { id: string; name: string }[] {
  const known = new Set(library.map((entry) => entry.id));
  const missing = [...new Set(usedIds.filter((id): id is string => !!id && !known.has(id)))].sort();
  return [...library.map(({ id, name }) => ({ id, name })), ...missing.map((id) => ({ id, name: id }))];
}
