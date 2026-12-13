import { useEffect, useState } from 'react';
import { collectTags } from '../services/project-filter';

/** The tags projects use today, to suggest in an open project's settings. */
export function useKnownTags(): string[] {
  const [known, setKnown] = useState<string[]>([]);
  useEffect(() => {
    let gone = false;
    void (async () => {
      const res = await window.api.studioProjectList();
      if (!gone && res.success && res.projects) setKnown(collectTags(res.projects).map((t) => t.tag));
    })();
    return () => {
      gone = true;
    };
  }, []);
  return known;
}
