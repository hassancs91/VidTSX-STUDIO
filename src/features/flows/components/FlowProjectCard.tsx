import { Workflow } from 'lucide-react';
import type { FlowProjectSummary } from '@shared/ipc/types';
import { FlowCardMenu, type FlowCardAction } from './FlowCardMenu';

interface Props {
  project: FlowProjectSummary;
  /** Packaged flows (built-in, installed) are read-only. */
  readOnly: boolean;
  /** Built-ins cannot be removed. */
  removable?: boolean;
  onOpen: (id: string) => void;
  onAction: (id: string, action: FlowCardAction) => void;
}

function formatDate(ts: number): string {
  return new Date(ts).toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' });
}

export function FlowProjectCard({ project, readOnly, removable, onOpen, onAction }: Props) {
  return (
    <div
      className="group relative bg-app-surface rounded-[12px] overflow-visible border-[0.5px] border-border hover:bg-app-raise hover:border-border-hover transition-colors cursor-pointer"
      onClick={() => onOpen(project.id)}
      data-flow-card={project.id}
    >
      <div className="aspect-[16/9] bg-app-deep flex items-center justify-center rounded-t-[11px] overflow-hidden">
        {project.thumbnail ? (
          <img src={project.thumbnail} alt={project.name} className="w-full h-full object-cover" />
        ) : (
          <Workflow size={20} strokeWidth={1.2} className="text-text-dim" />
        )}
      </div>
      <div className="px-2 py-1.5">
        <p className="text-[12px] text-text-primary font-semibold line-clamp-1">{project.name}</p>
        <p className="text-[10px] text-text-muted mt-0.5">
          {formatDate(project.updatedAt)}
          {project.package ? ` · v${project.package.version}` : project.source !== 'user' ? ` · ${project.source}` : ''}
        </p>
      </div>
      <div className="absolute top-1.5 right-1.5 opacity-0 group-hover:opacity-100 focus-within:opacity-100 transition-opacity">
        <FlowCardMenu readOnly={readOnly} {...(removable !== undefined ? { removable } : {})} onAction={(action) => onAction(project.id, action)} />
      </div>
    </div>
  );
}
