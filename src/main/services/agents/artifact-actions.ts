// The stage action bar (agents plan §1.4): what an artifact can be handed to.
//
// Every action is main-side work plus a NAVIGATION hint. The renderer never
// decides where a file goes — it asks for an action by name and is told which
// screen to switch to, so a handoff is one round trip rather than a path the
// renderer has to know how to use.
//
// "Save to Library" only applies to work files (documents, compositions).
// Generated media is already born-managed library content (§1.11), so for a
// video or an image set the action reports the path it is already at rather
// than making a second copy of it.

import fs from 'fs/promises';
import path from 'path';
import { clipboard, shell } from 'electron';
import type {
  AgentArtifactActionKind,
  AgentArtifactActionResponse,
} from '../../../shared/ipc/types';
import type { AgentArtifact } from '../../../shared/types/agents';
import { makeLibraryDir } from '../library/library-dir';
import { ensureLibraryRoot, resolveLibraryPath } from '../library/library-paths';
import { upsertEntry } from '../library/library-store';
import { sanitizeFolder, slugify, GENERATED_FOLDER } from '../library/library-filing';
import { importShot } from '../studio/shot-import';
import { getProjectsDir } from '../../utils/paths';
import { artifactFiles, artifactFilesIn, artifactRoot } from './artifact-paths';
import { copyCompositionFolder, copyVersionAssets } from './composition-copy';
import { runWebPageAction } from './web-page-actions';
import { logEngine } from '../../../logging/log-engine';

const log = logEngine.createLogger('AgentArtifactActions');

export interface ArtifactActionInput {
  agentId: string;
  sessionId: string;
  artifact: AgentArtifact;
  action: AgentArtifactActionKind;
  /** Library folder this session files into (§1.11). */
  libraryFolder?: string;
  brandId?: string;
  /** `open-in-studio`: the project the shot lands in. */
  projectId?: string;
  /** `export-site` / `open-in-browser`: the session's artifacts, for the
   *  page's media references. */
  artifacts?: AgentArtifact[];
  /** W8 Stage 2: a flow run's `files/` instead of the session workspace —
   *  the caller's `agentId` / `sessionId` are then labels only. */
  workspaceDir?: string;
}

function extensionFor(artifact: AgentArtifact): string {
  if (artifact.kind === 'composition') return '.tsx';
  if (artifact.kind === 'web-page') return '.html';
  return '.md';
}

/** Copy a work file into the library and register it as ordinary content. */
async function saveToLibrary(
  input: ArtifactActionInput,
  absPath: string,
): Promise<AgentArtifactActionResponse> {
  const root = await ensureLibraryRoot();
  const folder = sanitizeFolder(input.libraryFolder, GENERATED_FOLDER);
  const relPath = `${folder}/${slugify(input.artifact.title, input.artifact.kind)}${extensionFor(input.artifact)}`;
  const target = resolveLibraryPath(root, relPath);
  await makeLibraryDir(root, path.dirname(target));
  await fs.copyFile(absPath, target);
  // P3 part 4: a composition's files ride beside it as `<slug>.assets/`.
  if (input.artifact.kind === 'composition') await copyVersionAssets(absPath, target.replace(/\.tsx$/i, '.assets'));
  await upsertEntry(root, relPath, {
    origin: 'generated',
    description: input.artifact.title,
    ...(input.brandId ? { brandId: input.brandId } : {}),
  });
  return { success: true, relPath, navigateTo: 'assets' };
}

/**
 * A composition becomes a Creator project: its whole folder of versions (P3
 * part 4: the builder already saves the Creator's shape, `vN.tsx` + `vN.src/`
 * + `vN.assets/` + stills + `chat.json`), opened at the artifact's version. A
 * flat legacy composition becomes `v1.tsx`. Either way it appears in the
 * project list with no import step of its own.
 */
async function openInCreator(
  artifact: AgentArtifact,
  absPath: string,
): Promise<AgentArtifactActionResponse> {
  if (artifact.kind !== 'composition') {
    return { success: false, error: 'Only a motion graphic can be opened in Motion.' };
  }
  const project = await writeCreatorProject(artifact, absPath);
  return { success: true, navigateTo: 'creator', open: project };
}

async function openInStudio(
  input: ArtifactActionInput,
  absPath: string,
): Promise<AgentArtifactActionResponse> {
  if (input.artifact.kind !== 'composition') {
    return { success: false, error: 'Only a composition can be imported into Studio as a shot.' };
  }
  if (!input.projectId) {
    return {
      success: false,
      error: 'Open a Studio project first — a shot has to be imported into one.',
    };
  }
  const outcome = await importShot({
    projectId: input.projectId,
    sourcePath: absPath,
    name: input.artifact.title,
  });
  if (outcome.error) {
    return {
      success: false,
      error: outcome.conformable
        ? `${outcome.error} Import it from Studio to convert it first.`
        : outcome.error,
    };
  }
  return { success: true, navigateTo: 'studio' };
}

export async function runArtifactAction(
  input: ArtifactActionInput,
): Promise<AgentArtifactActionResponse> {
  const files = input.workspaceDir
    ? await artifactFilesIn(input.workspaceDir, input.artifact)
    : await artifactFiles(input.agentId, input.sessionId, input.artifact);
  const primary = files[0];
  if (!primary) {
    return { success: false, error: 'This artifact has no file yet.' };
  }

  switch (input.action) {
    case 'save-to-library': {
      if (artifactRoot(input.artifact) === 'library') {
        // Already born-managed — report where it is rather than duplicating it.
        const relPath =
          input.artifact.kind === 'video' || input.artifact.kind === 'audio'
            ? input.artifact.payload.relPath
            : input.artifact.kind === 'image-set'
              ? input.artifact.payload.items[0]?.relPath
              : undefined;
        return {
          success: true,
          ...(relPath ? { relPath } : {}),
          navigateTo: 'assets',
        };
      }
      return saveToLibrary(input, primary);
    }
    case 'open-in-creator':
      return openInCreator(input.artifact, primary);
    case 'open-in-studio':
      return openInStudio(input, primary);
    case 'open-folder':
      shell.showItemInFolder(primary);
      return { success: true };
    case 'copy-path':
      clipboard.writeText(primary);
      return { success: true };
    case 'export-site':
    case 'open-in-browser':
      return runWebPageAction(input);
    case 'send-to-queue':
      // Enqueueing is the caller's job: it mints the `job` artifact and emits
      // the same `job-request` the render tool does, so both routes are one
      // flow. Reaching here means the caller did not intercept it.
      log.warn('send-to-queue reached the generic action path', { artifact: input.artifact.id });
      return { success: false, error: 'Only a composition can be sent to the render queue.' };
    case 'freeze-to-flow':
      // W8 Stage 5: the renderer freezes over FLOWS_FREEZE (it needs the
      // session, not a file) and navigates to the canvas itself.
      return { success: false, error: 'Freezing is done from the agent stage, over the flows channel.' };
  }
}

/**
 * A fresh `<projectsDir>/<name>/` folder holding the composition's folder of
 * versions (a flat file: `v1.tsx`). The name is claimed by `mkdir` failing
 * rather than by a stat-then-create, so two handoffs of the same title cannot
 * both win the same folder.
 */
export async function writeCreatorProject(
  artifact: AgentArtifact,
  sourcePath: string,
): Promise<{ folderPath: string; versionPath: string }> {
  const base = slugify(artifact.title, 'agent-composition');
  const root = getProjectsDir();
  await fs.mkdir(root, { recursive: true });
  let name = base;
  for (let n = 2; n < 100; n += 1) {
    try {
      await fs.mkdir(path.join(root, name), { recursive: false });
      break;
    } catch {
      name = `${base}-${n}`;
    }
  }
  const folderPath = path.join(root, name);
  await fs.mkdir(folderPath, { recursive: true });
  const versionPath = await copyCompositionFolder(sourcePath, folderPath);
  return { folderPath, versionPath };
}
