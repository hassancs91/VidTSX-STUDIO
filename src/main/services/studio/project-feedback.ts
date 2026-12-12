// The feedback store: reads and writes `<project>/feedback/feedback.json` and
// the PNG of each drawing. Every change is read-change-write on the file, one
// at a time per project, so what an outside editor wrote (a reply, a done
// mark) is kept when the Studio saves another item.

import fs from 'fs/promises';
import path from 'path';
import {
  FEEDBACK_CARD_REJECTED_NOTE,
  FEEDBACK_DIR,
  FEEDBACK_FILE,
  FEEDBACK_FILE_COMMENT,
  FEEDBACK_LIMITS,
  STUDIO_FEEDBACK_VERSION,
  type StudioFeedbackDoc,
  type StudioFeedbackFormat,
  type StudioFeedbackItem,
  type StudioFeedbackSyncChange,
} from '../../../shared/types/studio-feedback';
import { logEngine } from '../../../logging/log-engine';
import { renameWithRetry } from '../../utils/rename-retry';
import {
  FeedbackInputError,
  checkCardId,
  checkFormat,
  checkItemId,
  checkPatch,
  checkStatus,
  checkStoredItem,
  checkSyncChanges,
  checkText,
} from './project-feedback-validate';
import { getProjectDir } from './studio-paths';

const log = logEngine.createLogger('StudioFeedback');
const PNG_SIGNATURE = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);

const chains = new Map<string, Promise<void>>();

/** One change at a time per project, in arrival order. */
function serialize<T>(projectId: string, job: () => Promise<T>): Promise<T> {
  const run = (chains.get(projectId) ?? Promise.resolve()).then(job);
  const tail = run.then(
    () => undefined,
    () => undefined,
  );
  chains.set(projectId, tail);
  void tail.then(() => {
    if (chains.get(projectId) === tail) chains.delete(projectId);
  });
  return run;
}

async function feedbackDir(projectId: string): Promise<string> {
  return path.join(await getProjectDir(projectId), FEEDBACK_DIR);
}

function imageName(id: number): string {
  return `${id}.png`;
}

function emptyDoc(projectId: string, format: StudioFeedbackFormat): StudioFeedbackDoc {
  return {
    version: STUDIO_FEEDBACK_VERSION,
    _comment: FEEDBACK_FILE_COMMENT,
    projectId,
    ...format,
    updatedAt: '',
    items: [],
  };
}

function sortItems(items: StudioFeedbackItem[]): StudioFeedbackItem[] {
  return [...items].sort((a, b) => a.time - b.time || a.id - b.id);
}

async function readDoc(projectId: string, format: StudioFeedbackFormat): Promise<StudioFeedbackDoc> {
  const file = path.join(await feedbackDir(projectId), FEEDBACK_FILE);
  let raw: string;
  try {
    raw = await fs.readFile(file, 'utf8');
  } catch (err) {
    if ((err as NodeJS.ErrnoException).code === 'ENOENT') return emptyDoc(projectId, format);
    throw err;
  }
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    throw new FeedbackInputError('feedback.json is not valid JSON. Fix or remove the file in the project folder.');
  }
  const items = (parsed as { items?: unknown } | null)?.items;
  if (!Array.isArray(items)) {
    throw new FeedbackInputError('feedback.json has no list of items. Fix or remove the file in the project folder.');
  }
  if (items.length > FEEDBACK_LIMITS.items) throw new FeedbackInputError('feedback.json holds too many items.');
  const checked = items.map((item) => checkStoredItem(item, format.fps));
  if (new Set(checked.map((i) => i.id)).size !== checked.length) {
    throw new FeedbackInputError('feedback.json uses one item id twice.');
  }
  return { ...emptyDoc(projectId, format), updatedAt: stringOr((parsed as { updatedAt?: unknown }).updatedAt), items: sortItems(checked) };
}

function stringOr(value: unknown): string {
  return typeof value === 'string' ? value.slice(0, 40) : '';
}

/** Atomic write: a temp file in the same folder, then a rename over the file. */
async function writeDoc(projectId: string, doc: StudioFeedbackDoc): Promise<StudioFeedbackDoc> {
  const dir = await feedbackDir(projectId);
  await fs.mkdir(dir, { recursive: true });
  const next: StudioFeedbackDoc = { ...doc, updatedAt: new Date().toISOString(), items: sortItems(doc.items) };
  const target = path.join(dir, FEEDBACK_FILE);
  const tmp = `${target}.${process.pid}.tmp`;
  await fs.writeFile(tmp, `${JSON.stringify(next, null, 2)}\n`, 'utf8');
  await renameWithRetry(tmp, target);
  return next;
}

async function removeImage(projectId: string, id: number): Promise<void> {
  await fs.rm(path.join(await feedbackDir(projectId), imageName(id)), { force: true });
}

/** The project's feedback; a project with none yet gives an empty list. */
export async function loadFeedback(projectId: string, format: unknown): Promise<StudioFeedbackDoc> {
  const checked = checkFormat(format);
  return serialize(projectId, () => readDoc(projectId, checked));
}

/** Create an item (no id) or change the given fields of one. */
export async function saveFeedbackItem(projectId: string, format: unknown, patch: unknown): Promise<{ doc: StudioFeedbackDoc; id: number }> {
  const checkedFormat = checkFormat(format);
  const change = checkPatch(patch);
  return serialize(projectId, async () => {
    const doc = await readDoc(projectId, checkedFormat);
    const now = new Date().toISOString();
    let item: StudioFeedbackItem;
    if (change.id === undefined) {
      if (change.time === undefined) throw new FeedbackInputError('A new feedback item needs a time.');
      if (doc.items.length >= FEEDBACK_LIMITS.items) {
        throw new FeedbackInputError(`A project can hold at most ${FEEDBACK_LIMITS.items} feedback items.`);
      }
      item = {
        id: doc.items.reduce((max, i) => Math.max(max, i.id), 0) + 1,
        time: change.time,
        frame: 0,
        text: '',
        status: 'open',
        createdAt: now,
        updatedAt: now,
      };
    } else {
      const found = doc.items.find((i) => i.id === change.id);
      if (!found) throw new FeedbackInputError(`Feedback item #${change.id} is no longer there.`);
      item = { ...found, updatedAt: now };
    }
    if (change.time !== undefined) item.time = change.time;
    if (change.end !== undefined) {
      // The end's anchors belong to that end: a new end without them has none.
      delete item.endAnchors;
      if (change.end === null) delete item.end;
      else item.end = change.end;
    }
    if (item.end !== undefined && item.end <= item.time) delete item.end;
    if (change.endAnchors !== undefined && item.end !== undefined) item.endAnchors = change.endAnchors;
    if (change.time !== undefined || change.end !== undefined) delete item.cutOut;
    if (change.text !== undefined) item.text = change.text;
    if (change.status !== undefined) {
      item.status = change.status;
      // The user's own mark wins over a review card the answer waited in.
      delete item.card;
    }
    if (change.anchors !== undefined) item.anchors = change.anchors;
    let dropImage = false;
    if (change.drawing !== undefined) {
      // A picture of other marks misleads its reader: it goes with every
      // change, and the Studio takes a new one when the drawing is finished.
      delete item.image;
      dropImage = true;
      if (change.drawing === null || change.drawing.strokes.length === 0) delete item.drawing;
      else item.drawing = change.drawing;
    }
    item.frame = Math.round(item.time * checkedFormat.fps);
    const saved = await writeDoc(projectId, { ...doc, items: [...doc.items.filter((i) => i.id !== item.id), item] });
    if (dropImage) await removeImage(projectId, item.id);
    log.info(change.id === undefined ? 'Feedback item added' : 'Feedback item changed', { projectId, id: item.id });
    return { doc: saved, id: item.id };
  });
}

export async function deleteFeedbackItem(projectId: string, format: unknown, id: unknown): Promise<StudioFeedbackDoc> {
  const checkedFormat = checkFormat(format);
  const itemId = checkItemId(id);
  return serialize(projectId, async () => {
    const doc = await readDoc(projectId, checkedFormat);
    if (!doc.items.some((i) => i.id === itemId)) return doc;
    const saved = await writeDoc(projectId, { ...doc, items: doc.items.filter((i) => i.id !== itemId) });
    await removeImage(projectId, itemId);
    log.info('Feedback item deleted', { projectId, id: itemId });
    return saved;
  });
}

/** Keep the PNG of an item's frame with its drawing on it, and name it in the item. */
export async function saveFeedbackImage(projectId: string, format: unknown, id: unknown, png: Buffer): Promise<StudioFeedbackDoc> {
  const checkedFormat = checkFormat(format);
  const itemId = checkItemId(id);
  if (!Buffer.isBuffer(png) || png.length < PNG_SIGNATURE.length || !png.subarray(0, PNG_SIGNATURE.length).equals(PNG_SIGNATURE)) {
    throw new FeedbackInputError('The frame picture is not a PNG.');
  }
  if (png.length > FEEDBACK_LIMITS.imageBytes) throw new FeedbackInputError('The frame picture is too large.');
  return serialize(projectId, async () => {
    const doc = await readDoc(projectId, checkedFormat);
    const item = doc.items.find((i) => i.id === itemId);
    if (!item?.drawing) throw new FeedbackInputError(`Feedback item #${itemId} has no drawing to picture.`);
    const dir = await feedbackDir(projectId);
    await fs.mkdir(dir, { recursive: true });
    const target = path.join(dir, imageName(itemId));
    const tmp = `${target}.${process.pid}.tmp`;
    await fs.writeFile(tmp, png);
    await renameWithRetry(tmp, target);
    const image = `${FEEDBACK_DIR}/${imageName(itemId)}`;
    const items = doc.items.map((i) => (i.id === itemId ? { ...i, image, updatedAt: new Date().toISOString() } : i));
    return writeDoc(projectId, { ...doc, items });
  });
}

/** Answer an item: mark it done (with what was changed) or open again. The
 *  reply is the answerer's field; nothing else of the item changes. */
export async function answerFeedbackItem(
  projectId: string,
  format: unknown,
  id: unknown,
  answer: { status: unknown; reply?: unknown; card?: unknown },
): Promise<{ doc: StudioFeedbackDoc; item: StudioFeedbackItem }> {
  const checkedFormat = checkFormat(format);
  const itemId = checkItemId(id);
  // An answer that waits in a review card leaves the item open until the card is applied.
  const card = answer.card === undefined || answer.card === null ? undefined : checkCardId(answer.card);
  const status = card ? 'open' : checkStatus(answer.status);
  const reply = answer.reply === undefined ? undefined : checkText(answer.reply, 'reply');
  return serialize(projectId, async () => {
    const doc = await readDoc(projectId, checkedFormat);
    const found = doc.items.find((i) => i.id === itemId);
    if (!found) throw new FeedbackInputError(`Feedback item #${itemId} is no longer there.`);
    const item: StudioFeedbackItem = { ...found, status, updatedAt: new Date().toISOString() };
    if (reply !== undefined) item.reply = reply;
    if (card) item.card = card;
    else delete item.card;
    const saved = await writeDoc(projectId, { ...doc, items: doc.items.map((i) => (i.id === itemId ? item : i)) });
    log.info('Feedback item answered', { projectId, id: itemId, status, waitsInCard: card !== undefined });
    return { doc: saved, item };
  });
}

function placeItem(item: StudioFeedbackItem, place: NonNullable<StudioFeedbackSyncChange['place']>, fps: number): StudioFeedbackItem {
  const next: StudioFeedbackItem = { ...item, time: place.time, frame: Math.round(place.time * fps) };
  if (place.end === null) delete next.end;
  else next.end = place.end;
  if (place.cutOut) next.cutOut = true;
  else delete next.cutOut;
  return next;
}

function settleCard(item: StudioFeedbackItem, outcome: NonNullable<StudioFeedbackSyncChange['card']>): StudioFeedbackItem {
  if (!item.card) return item;
  const next: StudioFeedbackItem = { ...item };
  if (outcome === 'applied') next.status = 'done';
  if (outcome === 'reopened') next.status = 'open';
  if (outcome === 'rejected') {
    next.status = 'open';
    delete next.card;
    if (!next.reply?.endsWith(FEEDBACK_CARD_REJECTED_NOTE)) {
      next.reply = `${next.reply ? `${next.reply} ` : ''}${FEEDBACK_CARD_REJECTED_NOTE}`.slice(0, FEEDBACK_LIMITS.textChars);
    }
  }
  if (outcome === 'gone') delete next.card;
  return next;
}

/**
 * Bring items in line with the edit: move them to where their moment is on
 * the timeline now, and close or reopen the ones whose answer waited in a
 * review card. An item deleted meanwhile is skipped. Nothing the user wrote
 * changes, and `updatedAt` stays: this is the edit moving, not the note.
 */
export async function syncFeedbackItems(projectId: string, format: unknown, changes: unknown): Promise<StudioFeedbackDoc> {
  const checkedFormat = checkFormat(format);
  const wanted = checkSyncChanges(changes);
  return serialize(projectId, async () => {
    const doc = await readDoc(projectId, checkedFormat);
    let moved = 0;
    let settled = 0;
    const items = doc.items.map((item) => {
      let next = item;
      for (const change of wanted) {
        if (change.id !== item.id) continue;
        if (change.place) {
          next = placeItem(next, change.place, checkedFormat.fps);
          moved += 1;
        }
        if (change.card && next.card) {
          next = settleCard(next, change.card);
          settled += 1;
        }
      }
      return next;
    });
    if (moved === 0 && settled === 0) return doc;
    const saved = await writeDoc(projectId, { ...doc, items });
    log.info('Feedback brought in line with the edit', { projectId, moved, settled });
    return saved;
  });
}

/** The PNG of an item's frame with its drawing on it; null when there is none. */
export async function readFeedbackImage(projectId: string, id: unknown): Promise<Buffer | null> {
  const itemId = checkItemId(id);
  try {
    return await fs.readFile(path.join(await feedbackDir(projectId), imageName(itemId)));
  } catch (err) {
    if ((err as NodeJS.ErrnoException).code === 'ENOENT') return null;
    throw err;
  }
}

/** How many items wait for an answer. Never throws: a project with no
 *  feedback, or a file that cannot be read, counts as none. */
export async function countOpenFeedback(projectId: string): Promise<number> {
  try {
    const raw = await fs.readFile(path.join(await feedbackDir(projectId), FEEDBACK_FILE), 'utf8');
    const items = (JSON.parse(raw) as { items?: unknown } | null)?.items;
    if (!Array.isArray(items)) return 0;
    return items.filter((i) => typeof i === 'object' && i !== null && (i as { status?: unknown }).status !== 'done').length;
  } catch {
    return 0;
  }
}
