// The project screen's states, each forced: loading, empty, error, no match.
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { StudioProjectSummary } from '@shared/ipc/types';
import { EMPTY_QUERY, type ProjectQuery } from '../services/project-filter';

const list = vi.hoisted(() => ({ value: {} as Record<string, unknown> }));
const kept = vi.hoisted(() => ({ query: undefined as unknown }));
vi.mock('../hooks/useStudioProjects', () => ({ useStudioProjects: () => list.value }));
vi.mock('../hooks/useBrandList', () => ({ useBrandList: () => [] }));
vi.mock('../hooks/usePresetList', () => ({ usePresetList: () => [] }));
vi.mock('../hooks/useProjectFilter', async () => {
  const { filterProjects, isFiltering } = await import('../services/project-filter');
  return {
    useProjectFilter: (projects: StudioProjectSummary[]) => {
      const query = kept.query as ProjectQuery;
      return { query, sort: 'updated', shown: filterProjects(projects, query), filtering: isFiltering(query), setQuery: () => undefined, setSort: () => undefined, clear: () => undefined };
    },
  };
});
vi.mock('@renderer/hooks/useProjectPosters', () => ({ useProjectPosters: () => ({ getPoster: () => null }) }));
vi.mock('./NewProjectDialog', () => ({ NewProjectDialog: () => null }));
vi.mock('./ExportPackageDialog', () => ({ ExportPackageDialog: () => null }));
vi.mock('./ImportPackageDialog', () => ({ ImportPackageDialog: () => null }));

const { ProjectBrowser } = await import('./ProjectBrowser');

const project: StudioProjectSummary = {
  id: 'a', name: 'Race condition', width: 1920, height: 1080, fps: 30, createdAt: '2026-01-01', updatedAt: '2026-01-01',
  assetCount: 1, folderPath: '', tags: ['promo', 'client a', 'short', 'draft', 'old'],
};
const screen = (state: Record<string, unknown>) => {
  list.value = { status: 'ready', projects: [], root: '', error: null, ...state };
  return renderToStaticMarkup(createElement(ProjectBrowser, { onOpen: () => undefined }));
};

beforeEach(() => {
  kept.query = EMPTY_QUERY;
});

describe('ProjectBrowser states', () => {
  it('loading', () => {
    expect(screen({ status: 'loading' })).toContain('Loading projects');
  });

  it('empty: says so and offers no filters', () => {
    const html = screen({});
    expect(html).toContain('No projects yet');
    expect(html).not.toContain('data-project-filters');
  });

  it('error: the message, and no empty or no-match text', () => {
    const html = screen({ status: 'error', error: 'The projects could not be read.' });
    expect(html).toContain('The projects could not be read.');
    expect(html).not.toContain('No projects');
  });

  it('no match: says so with a way back, and no card', () => {
    kept.query = { ...EMPTY_QUERY, text: 'zzz' };
    const html = screen({ projects: [project] });
    expect(html).toContain('No projects match');
    expect(html).toContain('Clear filters');
    expect(html).toContain('0 of 1');
    expect(html).not.toContain('data-project-card');
  });

  it('with projects: the card shows three tags and counts the rest, and every filter has a name', () => {
    const html = screen({ projects: [project] });
    expect(html).toContain('client a');
    expect(html).toContain('+2');
    for (const name of ['Search projects', 'Brand', 'Preset', 'Format', 'Hide done', 'Sort by', 'Mark Race condition as done', 'Edit tags of Race condition']) {
      expect(html).toContain(`aria-label="${name}"`);
    }
  });

  it('done projects show a Done chip and "No projects match" when Hide done hides them all', () => {
    const doneProject: StudioProjectSummary = { ...project, doneAt: '2026-12-12T10:00:00.000Z' };
    const shownHtml = screen({ projects: [doneProject] });
    expect(shownHtml).toContain('data-done-chip="true"');
    expect(shownHtml).toContain('aria-label="Mark Race condition as not done"');

    kept.query = { ...EMPTY_QUERY, hideDone: true };
    const hiddenHtml = screen({ projects: [doneProject] });
    expect(hiddenHtml).toContain('No projects match');
    expect(hiddenHtml).toContain('Clear filters');
    expect(hiddenHtml).not.toContain('data-project-card');
  });
});
