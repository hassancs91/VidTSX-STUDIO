// What the tag editor does to its list: adding typed text, taking a tag away,
// and which known tags to suggest. Pure.

import { PROJECT_TAGS_MAX, normalizeTags, tagKey } from '@shared/studio/project-tags';

const SUGGESTIONS_MAX = 6;

export const tagsFull = (tags: readonly string[]): boolean => tags.length >= PROJECT_TAGS_MAX;

/** The list with the typed text added; commas separate tags. A tag already in
 *  the list, or one past the limit, changes nothing. */
export function addTags(tags: readonly string[], typed: string): string[] {
  return normalizeTags([...tags, ...typed.split(',')]);
}

export function removeTag(tags: readonly string[], tag: string): string[] {
  return tags.filter((t) => t !== tag);
}

/** Known tags that fit what is typed and are not on the project yet. */
export function suggestTags(known: readonly string[], tags: readonly string[], typed: string): string[] {
  if (tagsFull(tags)) return [];
  const taken = new Set(tags.map(tagKey));
  const part = tagKey(typed.trim());
  return normalizeKnown(known)
    .filter((tag) => !taken.has(tagKey(tag)) && tagKey(tag).includes(part))
    .slice(0, SUGGESTIONS_MAX);
}

/** One spelling per tag; the list itself may be longer than a project's. */
function normalizeKnown(known: readonly string[]): string[] {
  const byKey = new Map<string, string>();
  for (const tag of known) if (!byKey.has(tagKey(tag))) byKey.set(tagKey(tag), tag);
  return [...byKey.values()];
}
