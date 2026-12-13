import type { StudioProject } from '../types';
import { useKnownTags } from '../hooks/useKnownTags';
import { TagEditor } from './TagEditor';

interface Props {
  tags: readonly string[];
  onUpdate: (updater: (prev: StudioProject) => StudioProject) => void;
}

/** The open project's tags in Project Settings: saved with the document, like its name. */
export function ProjectTagFields({ tags, onUpdate }: Props) {
  const known = useKnownTags();
  return (
    <TagEditor
      tags={tags}
      known={known}
      onChange={(next) =>
        onUpdate((prev) => {
          const { tags: _old, ...rest } = prev;
          return next.length > 0 ? { ...rest, tags: next } : rest;
        })
      }
    />
  );
}
