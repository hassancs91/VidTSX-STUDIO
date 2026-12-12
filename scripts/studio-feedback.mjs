// Read and answer the feedback left in VidTSX Studio on a project's live
// preview (`<project>/feedback/feedback.json`, written by the Feedback tab).
// For whoever edits the project from outside the app: Claude Code today.
//
//   node scripts/studio-feedback.mjs <project-folder>            open items
//   node scripts/studio-feedback.mjs <project-folder> --all      open and done
//   node scripts/studio-feedback.mjs <project-folder> --json     the same, as JSON
//   node scripts/studio-feedback.mjs <project-folder> --done 3 --reply "Moved the logo up"
//   node scripts/studio-feedback.mjs <project-folder> --reopen 3
//
// <project-folder> is one Studio project: the folder that holds project.json.
// Each item is printed with the files it is about: the picture of the frame
// with the drawing on it, and for every clip under the playhead the shot file
// or the media file. The file format is src/shared/types/studio-feedback.ts;
// how to edit a project from outside is docs/studio-outside-editing.md.
//
// Answering changes `status`, `reply` and `updatedAt` of one item and nothing
// else (it also lets go of a review card the item waited in). A reply says
// only what was changed; the Studio shows the state (done, open) itself. The Studio shows the answer the next time its window gets the focus.

import fs from 'node:fs/promises';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

const FEEDBACK_PATH = path.join('feedback', 'feedback.json');
const REPLY_MAX = 5000;

/** A mistake in how the script was called or in the files it was pointed at. */
export class FeedbackScriptError extends Error {}

export function parseArgs(argv) {
  const args = { folder: undefined, all: false, json: false, done: undefined, reopen: undefined, reply: undefined };
  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg === '--all') args.all = true;
    else if (arg === '--json') args.json = true;
    else if (arg === '--done' || arg === '--reopen' || arg === '--reply') {
      const value = argv[i + 1];
      if (value === undefined) throw new FeedbackScriptError(`${arg} needs a value.`);
      i += 1;
      if (arg === '--reply') args.reply = value;
      else args[arg.slice(2)] = parseId(value);
    } else if (arg.startsWith('--')) throw new FeedbackScriptError(`Unknown option ${arg}.`);
    else if (args.folder === undefined) args.folder = arg;
    else throw new FeedbackScriptError(`Unexpected argument "${arg}".`);
  }
  if (!args.folder) throw new FeedbackScriptError('Give the project folder (the one that holds project.json).');
  if (args.done !== undefined && args.reopen !== undefined) {
    throw new FeedbackScriptError('Use --done or --reopen, not both.');
  }
  if (args.reply !== undefined && args.done === undefined) {
    throw new FeedbackScriptError('--reply goes with --done.');
  }
  if (args.reply !== undefined && args.reply.length > REPLY_MAX) {
    throw new FeedbackScriptError(`The reply is longer than ${REPLY_MAX} characters.`);
  }
  return args;
}

function parseId(value) {
  const id = Number(value);
  if (!Number.isInteger(id) || id < 1) throw new FeedbackScriptError(`"${value}" is not an item number.`);
  return id;
}

async function readJson(file, what) {
  let text;
  try {
    text = await fs.readFile(file, 'utf8');
  } catch (error) {
    if (error && error.code === 'ENOENT') return undefined;
    throw new FeedbackScriptError(`Could not read ${what} at ${file}.`);
  }
  try {
    return JSON.parse(text);
  } catch {
    throw new FeedbackScriptError(`${what} at ${file} is not valid JSON.`);
  }
}

/** The feedback file, or an empty list when the project has none yet. */
export async function readFeedback(folder) {
  const doc = await readJson(path.join(folder, FEEDBACK_PATH), 'The feedback file');
  if (doc === undefined) return { items: [] };
  if (!doc || typeof doc !== 'object' || !Array.isArray(doc.items)) {
    throw new FeedbackScriptError(`The feedback file in ${folder} has no list of items.`);
  }
  return doc;
}

async function readProject(folder) {
  const project = await readJson(path.join(folder, 'project.json'), 'The project file');
  if (project === undefined) throw new FeedbackScriptError(`${folder} is not a Studio project: it has no project.json.`);
  return project && typeof project === 'object' ? project : {};
}

function asList(value) {
  return Array.isArray(value) ? value : [];
}

/** One anchor with the file it points at, as things stand in the project now. */
function describeAnchor(anchor, folder, project) {
  const out = { ...anchor };
  if (anchor.shotId) {
    const shot = asList(project.shots).find((s) => s && s.id === anchor.shotId);
    const dir = path.join(folder, 'shots', String(anchor.shotId));
    if (anchor.shotVersion !== undefined) out.shownFile = path.join(dir, `v${anchor.shotVersion}.tsx`);
    if (shot && Number.isInteger(shot.activeVersion)) {
      out.activeVersion = shot.activeVersion;
      out.activeFile = path.join(dir, `v${shot.activeVersion}.tsx`);
    } else out.missing = true;
  }
  if (anchor.assetId) {
    const asset = asList(project.assets).find((a) => a && a.id === anchor.assetId);
    if (asset && typeof asset.path === 'string') out.assetFile = asset.path;
    else out.missing = true;
  }
  return out;
}

/** The items to show, each with absolute paths to the files it is about. */
export async function listFeedback(folder, { all = false } = {}) {
  const project = await readProject(folder);
  const doc = await readFeedback(folder);
  const items = doc.items
    .filter((item) => item && typeof item === 'object' && (all || item.status !== 'done'))
    .sort((a, b) => (a.time ?? 0) - (b.time ?? 0))
    .map((item) => ({
      ...item,
      drawing: undefined,
      strokeCount: item.drawing && Array.isArray(item.drawing.strokes) ? item.drawing.strokes.length : 0,
      imageFile: typeof item.image === 'string' ? path.join(folder, item.image) : undefined,
      anchors: asList(item.anchors).map((anchor) => describeAnchor(anchor, folder, project)),
    }));
  const open = doc.items.filter((item) => item && item.status !== 'done').length;
  return { project: project.name ?? path.basename(folder), fps: doc.fps, open, total: doc.items.length, items };
}

/** Mark one item done (with a reply) or open again. Reads the file fresh and
 *  replaces it in one rename, so a half-written file is never seen. */
export async function answerFeedback(folder, id, { status, reply }) {
  const file = path.join(folder, FEEDBACK_PATH);
  const doc = await readFeedback(folder);
  const item = doc.items.find((entry) => entry && entry.id === id);
  if (!item) throw new FeedbackScriptError(`There is no feedback item ${id} in ${folder}.`);
  const now = new Date().toISOString();
  item.status = status;
  // An answer from here is final: it no longer waits for a review card in the Studio.
  delete item.card;
  delete item.cardRejected;
  if (status === 'done' && reply !== undefined) item.reply = reply;
  item.updatedAt = now;
  doc.updatedAt = now;
  const tmp = `${file}.${process.pid}.tmp`;
  await fs.writeFile(tmp, `${JSON.stringify(doc, null, 2)}\n`, 'utf8');
  await fs.rename(tmp, file);
  return item;
}

function clock(seconds) {
  const s = Math.max(0, Number(seconds) || 0);
  const m = Math.floor(s / 60);
  return `${m}:${(s - m * 60).toFixed(2).padStart(5, '0')}`;
}

export function formatList(list) {
  const lines = [`${list.project}: ${list.open} open of ${list.total} feedback item${list.total === 1 ? '' : 's'}`];
  if (list.items.length === 0) lines.push('Nothing to show.');
  for (const item of list.items) {
    const range = item.end !== undefined ? ` to ${clock(item.end)}` : '';
    lines.push('', `#${item.id} [${item.status}] at ${clock(item.time)}${range} (frame ${item.frame})`);
    lines.push(`  ${item.text ? item.text : '(no text: look at the drawing)'}`);
    if (item.cutOut) lines.push('  this moment is no longer on the timeline (cut out); the time is the place of the cut');
    if (item.card && item.status !== 'done') lines.push('  already answered in the Studio: waits there for the review card to be applied');
    if (item.cardRejected) lines.push('  the reply below was proposed in the Studio and the person rejected it: nothing changed');
    if (item.imageFile) lines.push(`  picture: ${item.imageFile} (${item.strokeCount} mark${item.strokeCount === 1 ? '' : 's'})`);
    for (const a of item.anchors) {
      const name = a.name ? ` "${a.name}"` : '';
      if (a.shotId) {
        const frame = a.shotFrame !== undefined ? `, frame ${a.shotFrame} of the shot` : '';
        lines.push(`  shot${name} (${a.shotId}) on ${a.trackId}, was showing v${a.shotVersion}${frame}`);
        if (a.missing) lines.push('    this shot is no longer in the project');
        else if (a.activeVersion !== a.shotVersion) lines.push(`    now on v${a.activeVersion}: ${a.activeFile}`);
        else lines.push(`    file: ${a.activeFile}`);
      } else if (a.assetId) {
        const at = a.sourceTime !== undefined ? `, ${clock(a.sourceTime)} into the file` : '';
        lines.push(`  ${a.kind}${name} on ${a.trackId}${at}`);
        lines.push(a.missing ? '    this file is no longer in the project' : `    file: ${a.assetFile}`);
      } else lines.push(`  ${a.kind}${name} on ${a.trackId} (clip ${a.clipId})`);
    }
    if (item.reply) lines.push(`  reply: ${item.reply}`);
  }
  return lines.join('\n');
}

export async function main(argv) {
  const args = parseArgs(argv);
  const folder = path.resolve(args.folder);
  if (args.done !== undefined) {
    const item = await answerFeedback(folder, args.done, { status: 'done', reply: args.reply });
    return `Item ${item.id} marked done.`;
  }
  if (args.reopen !== undefined) {
    const item = await answerFeedback(folder, args.reopen, { status: 'open' });
    return `Item ${item.id} is open again.`;
  }
  const list = await listFeedback(folder, { all: args.all });
  return args.json ? JSON.stringify(list, null, 2) : formatList(list);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  try {
    console.log(await main(process.argv.slice(2)));
  } catch (error) {
    if (!(error instanceof FeedbackScriptError)) throw error;
    console.error(error.message);
    process.exitCode = 1;
  }
}
