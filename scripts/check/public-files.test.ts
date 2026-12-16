// Guard: internal plans, logs and personal settings never land in the public repo.
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { misplacedFiles, trackedPaths } from './public-files.mjs';

describe('the public files guard', () => {
  it('flags logs, release plans, loose root plans and personal settings', () => {
    const bad = [
      'Status.md',
      'NEW_PLAN.md',
      'internal/STATUS.md',
      '.work/LOG.md',
      '.claude/settings.json',
      'docs/release-1.7/PLAN.md',
      'docs/HANDOFF.md',
      'docs/studio/NEXT-SESSION-2.md',
      'docs/studio/decisions/notes.md',
    ];
    expect(misplacedFiles(bad)).toEqual(bad);
  });

  it('allows guides, design docs, release notes and docs beside the code', () => {
    const good = [
      'README.md',
      'docs/README.md',
      'docs/flows-plan.md',
      'docs/studio/PLAN.md',
      'docs/release-notes/1.6.2.md',
      'docs/render-box/claude-code-hook/README.md',
      'docs/examples/agent-starter/skills/writing-hooks/SKILL.md',
      'scripts/bench/README.md',
    ];
    expect(misplacedFiles(good)).toEqual([]);
  });

  it('finds nothing misplaced in this repo', () => {
    const misplaced = misplacedFiles(trackedPaths(resolve(__dirname, '../..')));
    expect(misplaced, 'move these to the private internal/ repo (see CLAUDE.md, "Public and private files")').toEqual([]);
  });
});
