import { Workflow, Plus, Upload } from 'lucide-react';
import type { FlowProjectSummary } from '@shared/ipc/types';
import { FlowProjectCard } from './FlowProjectCard';
import type { FlowCardAction } from './FlowCardMenu';

interface Props {
  projects: FlowProjectSummary[];
  onCreate: () => void;
  onImport: () => void;
  onOpen: (id: string) => void;
  onAction: (id: string, action: FlowCardAction) => void;
}

type Group = 'mine' | 'builtin' | 'installed';

const GROUPS: { id: Group; label: string; empty: string }[] = [
  { id: 'mine', label: 'My flows', empty: 'Flows you create, duplicate, freeze or import appear here.' },
  { id: 'builtin', label: 'Built-in', empty: 'The flows that ship with the app could not be found — the app resources are missing.' },
  { id: 'installed', label: 'Installed', empty: 'Flows installed from a .vidtsxflow file or an agent package appear here.' },
];

/** Reads the `source` column: `builtin` / `installed` rows mirror a packaged
 *  flow's folder (W8 Stage 6); everything else is the user's. */
export function groupFor(project: Pick<FlowProjectSummary, 'source'>): Group {
  if (project.source === 'builtin') return 'builtin';
  if (project.source === 'installed') return 'installed';
  return 'mine';
}

const SECONDARY = 'inline-flex items-center gap-1.5 h-[26px] px-3 rounded-[8px] text-[11px] text-text-secondary hover:bg-app-hover hover:text-text-primary';
// New Flow: the one hero of the list.
const HERO = 'inline-flex items-center gap-1.5 h-[26px] px-3 rounded-[8px] bg-spectrum text-on-accent hover:brightness-110 text-[11px] font-bold';
// The list's own title. The mockup draws it as large display type (22 px);
// the app had it at 13 px. To go back: 'text-[13px] font-medium text-text-secondary'.
const LIST_TITLE_CLASS = 'font-display text-[22px] font-semibold tracking-[-0.02em] text-text-primary';

export function FlowProjectList({ projects, onCreate, onImport, onOpen, onAction }: Props) {
  if (projects.length === 0) {
    return (
      <div className="flex flex-col items-center justify-center h-full p-8 text-text-muted">
        <Workflow size={48} strokeWidth={1} className="text-text-ghost" />
        <p className="mt-4 font-display text-[14px] font-semibold text-text-secondary">No flows yet</p>
        <p className="mt-1 text-[12px] text-text-dim">Create a flow to chain prompts, images and generators visually.</p>
        <div className="mt-5 flex items-center gap-2">
          <button onClick={onCreate} className={HERO}>
            <Plus size={12} strokeWidth={2} />
            New Flow
          </button>
          <button onClick={onImport} className={SECONDARY} style={{ border: '0.5px solid var(--color-border-hover)' }} data-flow-import>
            <Upload size={12} strokeWidth={2} />
            Import
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="h-full overflow-auto p-6">
      <div className="flex items-center justify-between mb-5">
        <h1 className={LIST_TITLE_CLASS}>Flows</h1>
        <div className="flex items-center gap-2">
          <button onClick={onImport} className={SECONDARY} style={{ border: '0.5px solid var(--color-border-hover)' }} data-flow-import>
            <Upload size={12} strokeWidth={2} />
            Import
          </button>
          <button onClick={onCreate} className={HERO}>
            <Plus size={12} strokeWidth={2} />
            New Flow
          </button>
        </div>
      </div>

      {GROUPS.map((group) => {
        const rows = projects.filter((p) => groupFor(p) === group.id);
        return (
          <section key={group.id} className="mb-6" data-flow-group={group.id}>
            <h2 className="font-mono text-[11px] font-medium uppercase tracking-[0.12em] text-text-muted mb-2">
              {group.label}
              <span className="text-text-dim"> · {rows.length}</span>
            </h2>
            {rows.length === 0 ? (
              <p className="text-[11px] text-text-dim">{group.empty}</p>
            ) : (
              <div className="grid grid-cols-3 gap-3 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6 2xl:grid-cols-7">
                {rows.map((project) => (
                  <FlowProjectCard
                    key={project.id}
                    project={project}
                    readOnly={group.id !== 'mine'}
                    removable={group.id !== 'builtin'}
                    onOpen={onOpen}
                    onAction={onAction}
                  />
                ))}
              </div>
            )}
          </section>
        );
      })}
    </div>
  );
}
