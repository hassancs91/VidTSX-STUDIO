// The rules for a project's tags, in one place: the loader, the IPC handler
// and the tag editor all use them. Tags are free text. Pure.

export const PROJECT_TAG_MAX_CHARS = 40;
export const PROJECT_TAGS_MAX = 20;

/** Two tags that differ only by case are the same tag. */
export const tagKey = (tag: string): string => tag.toLowerCase();

/** Clean tags from anything: strings only, trimmed, single spaces, no empty
 *  ones, no repeats (the first spelling wins), cut at both limits. */
export function normalizeTags(raw: unknown): string[] {
  if (!Array.isArray(raw)) return [];
  const tags: string[] = [];
  const seen = new Set<string>();
  for (const value of raw as unknown[]) {
    if (tags.length >= PROJECT_TAGS_MAX) break;
    if (typeof value !== 'string') continue;
    const tag = [...value.replace(/\s+/g, ' ').trim()].slice(0, PROJECT_TAG_MAX_CHARS).join('').trim();
    if (tag === '' || seen.has(tagKey(tag))) continue;
    seen.add(tagKey(tag));
    tags.push(tag);
  }
  return tags;
}
