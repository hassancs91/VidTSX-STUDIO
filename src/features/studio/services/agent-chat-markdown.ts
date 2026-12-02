// What the Studio assistant's chat shows of a message (1.5 sitting: "make the
// assistant chat look professional"). The text is Markdown; these are the
// pure parts of rendering it — the control marker the editor reads is hidden,
// and only plain web / mail links may leave the app.

/** The `[next: …]` control line the editor reads (agent-chat-format.ts). */
const TRAILING_NEXT_MARKER = /\n?[ \t]*\[next:\s*[^\]]+\][ \t]*$/i;

/** The message as the chat displays it: the trailing `[next: …]` marker
 *  removed (the editor still reads it from the stored text), and while a turn
 *  streams, a marker that has started but not closed yet is held back too so
 *  it never flashes on screen. */
export function chatDisplayText(text: string, streaming = false): string {
  let out = text.replace(/\s+$/, '').replace(TRAILING_NEXT_MARKER, '');
  if (streaming) out = out.replace(/\n?[ \t]*\[(n(e(x(t(:[^\]\n]*)?)?)?)?)?$/i, '');
  return out.replace(/\s+$/, '');
}

/** A link target that may open in the user's browser: http(s) and mailto
 *  only. Anything else (file:, javascript:, relative paths) stays inert. */
export function externalLinkTarget(href: string | undefined): string | null {
  if (!href) return null;
  try {
    const url = new URL(href);
    return url.protocol === 'http:' || url.protocol === 'https:' || url.protocol === 'mailto:' ? url.href : null;
  } catch {
    return null;
  }
}
