// Guard for the public repo: plans, status logs and session notes belong in the
// private `internal/` repo. Lists tracked files that are in the wrong place.
import { execFileSync } from 'node:child_process';

/** Markdown files allowed at the top of the repo. */
const ROOT_DOCS = new Set([
  'CLA.md', 'CLAUDE.md', 'CONTRIBUTING.md', 'LICENSE.md', 'PLAN.md',
  'README.md', 'SECURITY.md', 'THIRD_PARTY_NOTICES.md', 'UI_SPEC.md',
]);

/** Folders allowed in `docs/`. `studio` holds design docs only, with no subfolders. */
const DOCS_FOLDERS = new Set(['examples', 'images', 'release-notes', 'render-box', 'studio']);

const PRIVATE_FOLDERS = /^(internal|\.work|\.vidtsx-temp)\//;
const PRIVATE_FILES = new Set(['.claude/settings.json', '.claude/settings.local.json']);
const LOG_NAME = /(^|\/)(STATUS|HANDOFF|ORCHESTRATOR|NEXT-SESSION|RUNLOG|LOG)[^/]*\.md$/i;

/**
 * @param {string[]} paths tracked paths, with forward slashes
 * @returns {string[]} the ones that must not be public
 */
export function misplacedFiles(paths) {
  return paths.filter((path) => {
    if (PRIVATE_FOLDERS.test(path) || PRIVATE_FILES.has(path)) return true;
    const parts = path.split('/');
    if (parts.length === 1) return path.endsWith('.md') && !ROOT_DOCS.has(path);
    if (parts[0] !== 'docs') return false;
    if (LOG_NAME.test(path)) return true;
    if (parts.length === 2) return false;
    return !DOCS_FOLDERS.has(parts[1]) || (parts[1] === 'studio' && parts.length > 3);
  });
}

/** @returns {string[]} every path git tracks */
export function trackedPaths(root) {
  return execFileSync('git', ['ls-files', '-z'], { cwd: root, encoding: 'utf-8', maxBuffer: 64 * 1024 * 1024 })
    .split('\0')
    .filter(Boolean);
}
